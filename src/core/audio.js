import { sdk } from './sdk.js';

let audioCtx = null;
let masterGain = null;
let compressor = null;
let noiseBuffer = null;

let activeVoices = 0;
const MAX_VOICES = 16;
let lastCollectTime = 0;
let lastSellTime = 0;
let lastBazookaShotTime = 0;
let lastBazookaExplosionTime = 0;
let lastSwordSlashTime = 0;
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

function getNoiseBuffer(ctx) {
    if (!noiseBuffer) {
        const length = ctx.sampleRate * 1.5;
        noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
            data[i] = Math.random() * 2 - 1;
        }
    }
    return noiseBuffer;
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

function canPlaySound(minIntervalSec, lastTime, requiredVoices = 1) {
    if (sdk.isMuted || document.hidden || (activeVoices + requiredVoices) > MAX_VOICES) return false;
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
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), now + duration);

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

function triggerNoise({ startFilterFreq, endFilterFreq, duration, volume, filterType = 'lowpass', q = 1.0 }) {
    const ctx = getAudioGraph();
    if (!ctx || !masterGain) return;

    const now = ctx.currentTime;
    activeVoices++;

    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(startFilterFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFilterFreq), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.01, duration * 0.15));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    src.onended = () => {
        activeVoices = Math.max(0, activeVoices - 1);
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
    };

    src.start(now, Math.random() * 0.5, duration + 0.02);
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

export function playDoubleSwordSlashSound() {
    if (!canPlaySound(0.14, lastSwordSlashTime, 3)) return;
    lastSwordSlashTime = audioCtx.currentTime;

    const pitchVar = 0.95 + Math.random() * 0.1;

    triggerNoise({
        startFilterFreq: 3400 * pitchVar,
        endFilterFreq: 680 * pitchVar,
        duration: 0.26,
        volume: 0.14,
        filterType: 'bandpass',
        q: 2.1
    });

    triggerTone({
        startFreq: 1280 * pitchVar,
        endFreq: 390 * pitchVar,
        duration: 0.22,
        volume: 0.08,
        type: 'triangle',
        filterFreq: 3000
    });

    triggerTone({
        startFreq: 165 * pitchVar,
        endFreq: 38,
        duration: 0.28,
        volume: 0.145,
        type: 'sine',
        filterFreq: 380
    });
}

export function playBazookaShotSound() {
    if (!canPlaySound(0.12, lastBazookaShotTime, 3)) return;
    lastBazookaShotTime = audioCtx.currentTime;

    const pitchVar = 0.94 + Math.random() * 0.12;

    // Claquement lourd de mise à feu du tube
    triggerTone({
        startFreq: 240 * pitchVar,
        endFreq: 42,
        duration: 0.22,
        volume: 0.135,
        type: 'triangle',
        filterFreq: 780
    });

    // Impulsion sub-basse de recul
    triggerTone({
        startFreq: 110 * pitchVar,
        endFreq: 34,
        duration: 0.2,
        volume: 0.12,
        type: 'sine',
        filterFreq: 340
    });

    // Sifflement propulseur du missile
    triggerNoise({
        startFilterFreq: 2100 * pitchVar,
        endFilterFreq: 420,
        duration: 0.3,
        volume: 0.11,
        filterType: 'bandpass',
        q: 1.5
    });
}

export function playBazookaExplosionSound() {
    if (!canPlaySound(0.14, lastBazookaExplosionTime, 4)) return;
    lastBazookaExplosionTime = audioCtx.currentTime;

    const pitchVar = 0.92 + Math.random() * 0.16;

    // Impact sub-basse massif
    triggerTone({
        startFreq: 145 * pitchVar,
        endFreq: 22,
        duration: 0.62,
        volume: 0.22,
        type: 'sine',
        filterFreq: 360
    });

    // Déflagration saturée grave-médium
    triggerTone({
        startFreq: 98 * pitchVar,
        endFreq: 28,
        duration: 0.46,
        volume: 0.155,
        type: 'sawtooth',
        filterFreq: 290
    });

    // Craquement initial haute énergie
    triggerNoise({
        startFilterFreq: 2600 * pitchVar,
        endFilterFreq: 280,
        duration: 0.22,
        volume: 0.16,
        filterType: 'bandpass',
        q: 0.9
    });

    // Grondement et souffle prolongé de l'explosion
    triggerNoise({
        startFilterFreq: 1250 * pitchVar,
        endFilterFreq: 95,
        duration: 0.68,
        volume: 0.19,
        filterType: 'lowpass',
        q: 0.75
    });
}