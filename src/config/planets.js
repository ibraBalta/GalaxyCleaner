export const PLANETS_CONFIG = {
    earth: {
        count: 10000,
        targetTotalValue: 100000,
        types: [
            { name: 'gold', color: 0xffd700, value: 10, weight: 0.65 },
            { name: 'silver', color: 0xe2e8f0, value: 5, weight: 0.25 },
            { name: 'gem', color: 0x38bdf8, value: 22, weight: 0.1 }
        ]
    },
    mars: {
        count: 15000,
        targetTotalValue: 300000,
        types: [
            { name: 'pyrite', color: 0xf97316, value: 12, weight: 0.6 },
            { name: 'cobalt', color: 0x60a5fa, value: 25, weight: 0.28 },
            { name: 'aether', color: 0xe879f9, value: 48, weight: 0.12 }
        ]
    },
    saturn: {
        count: 20000,
        targetTotalValue: 600000,
        types: [
            { name: 'heliodor', color: 0xfacc15, value: 18, weight: 0.58 },
            { name: 'cryo_ring', color: 0x38bdf8, value: 36, weight: 0.28 },
            { name: 'starlight', color: 0xf472b6, value: 68, weight: 0.14 }
        ]
    },
    jupiter: {
        count: 80000,
        targetTotalValue: 1500000,
        arenaHalfSize: 140,
        types: [
            { name: 'amber_core', color: 0xf59e0b, value: 9, weight: 0.55 },
            { name: 'storm_quartz', color: 0x38bdf8, value: 22, weight: 0.30 },
            { name: 'metallic_h', color: 0xf43f5e, value: 48, weight: 0.15 }
        ]
    }
};