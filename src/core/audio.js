import { sdk } from './sdk.js';

let audioCtx = null;
let masterGain = null;
let compressor = null;

let activeVoices = 0;
const MAX_VOICES = 8;
let lastCollectTime = 0;
let lastSellTime = 0;
let comboPitchStep = 0;
let lastComboTime = 0;

function getAudioGraph() {
    if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();
        masterGain = audioCtx.createGain();
        compressor = audioCtx.createDynamicsCompressor();

        masterGain.gain.value = (sdk.isMuted || document.hidden) ? 0 : 0.75;
        compressor.threshold.value = -16;
        compressor.knee.value = 18;
        compressor.ratio.value = 6;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.12;

        masterGain.connect(compressor);
        compressor.connect(audioCtx.destination);
    }
    return audioCtx;
}

function syncMasterVolume() {
    if (!audioCtx || !masterGain) return;
    const target = (sdk.isMuted || document.hidden) ? 0 : 0.75;
    masterGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.02);
}

async function ensureAudioResumed() {
    const ctx = getAudioGraph();
    if (!ctx) return;
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
        try {
            await ctx.resume();
        } catch {
            // Ignoré hors geste utilisateur
        }
    }
    syncMasterVolume();
}

sdk.onSettingsChange(() => {
    syncMasterVolume();
});

document.addEventListener('visibilitychange', () => {
    syncMasterVolume();
    if (!document.hidden && audioCtx) {
        ensureAudioResumed();
    }
});

window.addEventListener('pointerdown', () => {
    ensureAudioResumed();
}, { passive: true });

window.addEventListener('keydown', () => {
    ensureAudioResumed();
}, { passive: true });

function canPlaySound(minIntervalSec, lastTime) {
    if (sdk.isMuted || document.hidden || activeVoices >= MAX_VOICES) return false;
    const ctx = getAudioGraph();
    if (!ctx) return false;
    if (ctx.state !== 'running') {
        ensureAudioResumed();
        if (ctx.state !== 'running') return false;
    }
    return (ctx.currentTime - lastTime) >= minIntervalSec;
}

function triggerTone({ startFreq, endFreq, duration, volume, type = 'sine', filterFreq = 2400 }) {
    const ctx = getAudioGraph();
    if (!ctx || !masterGain) return;

    const now = ctx.currentTime;
    activeVoices++;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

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
    if (!canPlaySound(0.055, lastCollectTime)) return;
    const now = audioCtx.currentTime;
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
    if (!canPlaySound(0.085, lastSellTime)) return;
    lastSellTime = audioCtx.currentTime;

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
    if (!canPlaySound(0.065, lastCollectTime)) return;
    lastCollectTime = audioCtx.currentTime;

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