import { sdk } from './sdk.js';

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
const masterGain = audioCtx.createGain();
const compressor = audioCtx.createDynamicsCompressor();

masterGain.gain.value = 0.75;
compressor.threshold.value = -16;
compressor.knee.value = 18;
compressor.ratio.value = 6;
compressor.attack.value = 0.003;
compressor.release.value = 0.12;

masterGain.connect(compressor);
compressor.connect(audioCtx.destination);

let activeVoices = 0;
const MAX_VOICES = 8;
let lastCollectTime = 0;
let lastSellTime = 0;
let comboPitchStep = 0;
let lastComboTime = 0;

async function ensureAudioResumed() {
    if (audioCtx.state === 'suspended' || audioCtx.state === 'interrupted') {
        try {
            await audioCtx.resume();
        } catch {
            // Ignoré hors geste utilisateur
        }
    }
}

document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        masterGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.02);
    } else {
        masterGain.gain.setTargetAtTime(sdk.isMuted ? 0 : 0.75, audioCtx.currentTime, 0.03);
        ensureAudioResumed();
    }
});

window.addEventListener('pointerdown', () => {
    ensureAudioResumed();
}, { passive: true });

function canPlaySound(minIntervalSec, lastTime) {
    if (sdk.isMuted || document.hidden || activeVoices >= MAX_VOICES) return false;
    if (audioCtx.state !== 'running') {
        ensureAudioResumed();
        if (audioCtx.state !== 'running') return false;
    }
    return (audioCtx.currentTime - lastTime) >= minIntervalSec;
}

function triggerTone({ startFreq, endFreq, duration, volume, type = 'sine', filterFreq = 2400 }) {
    const now = audioCtx.currentTime;
    activeVoices++;

    const osc = audioCtx.createOscillator();
    const filter = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.008, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    osc.onended = () => {
        activeVoices = Math.max(0, activeVoices - 1);
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
    };

    osc.start(now);
    osc.stop(now + duration + 0.01);
}

export function playCollectSound(cargoCount = 1) {
    const now = audioCtx.currentTime;
    if (!canPlaySound(0.055, lastCollectTime)) return;
    lastCollectTime = now;

    if (now - lastComboTime < 0.28) {
        comboPitchStep = Math.min(10, comboPitchStep + 1);
    } else {
        comboPitchStep = 0;
    }
    lastComboTime = now;

    const basePitch = 360 + comboPitchStep * 28 + Math.min(80, cargoCount * 0.15);
    triggerTone({
        startFreq: basePitch,
        endFreq: basePitch * 1.35,
        duration: 0.055,
        volume: 0.045,
        type: 'sine',
        filterFreq: 1800
    });
}

export function playSellSound() {
    const now = audioCtx.currentTime;
    if (!canPlaySound(0.085, lastSellTime)) return;
    lastSellTime = now;

    triggerTone({
        startFreq: 520,
        endFreq: 780,
        duration: 0.09,
        volume: 0.055,
        type: 'triangle',
        filterFreq: 2200
    });
}

export function playPopSound(pitch = 620, volume = 0.05) {
    const now = audioCtx.currentTime;
    if (!canPlaySound(0.065, lastCollectTime)) return;
    lastCollectTime = now;

    const safePitch = Math.max(180, Math.min(980, pitch));
    triggerTone({
        startFreq: safePitch,
        endFreq: safePitch * 1.25,
        duration: 0.065,
        volume: Math.min(0.07, volume),
        type: 'sine',
        filterFreq: 1900
    });
}