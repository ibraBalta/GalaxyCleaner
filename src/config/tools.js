export const TOOLS_CONFIG = [
    {
        id: 'twin_fork',
        title: 'TWIN FORK',
        cost: 0,
        x: 18.0,
        z: -3.5,
        upgradeX: 24.8,
        upgradeZ: -3.5,
        accent: 0xf59e0b,
        maxLevel: 5,
        getUpgradeCost: (lvl) => Math.round(500 * Math.pow(10, (lvl - 1) / 3)),
        getStats: (lvl) => {
            const l = Math.min(5, Math.max(1, lvl));
            const t = (l - 1) / 4;
            return {
                suctionRadius: 0,
                suctionForce: 0,
                pushForce: 55 + t * 75,
                pushWidthScale: 1 + t * 1.35,
                pushLengthScale: 1 + t * 0.25,
                maxCargo: 0,
                bazookaRange: 0,
                bazookaFireRate: 0,
                bazookaExplosionRadius: 0
            };
        }
    },
    {
        id: 'basic_vac',
        title: 'VACUUM',
        cost: 20000,
        x: 18.0,
        z: 5.5,
        upgradeX: 24.8,
        upgradeZ: 5.5,
        accent: 0x38bdf8,
        maxLevel: 5,
        getUpgradeCost: (lvl) => Math.round(5000 * Math.pow(2, lvl - 1)),
        getStats: (lvl) => {
            const t = (Math.min(5, Math.max(1, lvl)) - 1) / 4;
            return {
                suctionRadius: 6 + t * 3.5,
                suctionForce: 55 + t * 30,
                pushForce: 0,
                pushWidthScale: 1,
                pushLengthScale: 1,
                maxCargo: Math.round(500 + t * 1000),
                bazookaRange: 0,
                bazookaFireRate: 0,
                bazookaExplosionRadius: 0
            };
        }
    },
    {
        id: '4way_suction',
        title: 'MEGA VACUUM',
        cost: 200000,
        x: 18.0,
        z: 14.5,
        upgradeX: 24.8,
        upgradeZ: 14.5,
        accent: 0xc084fc,
        maxLevel: 5,
        getUpgradeCost: (lvl) => Math.round(50000 * Math.pow(10, (lvl - 1) / 3)),
        getStats: (lvl) => {
            const t = (Math.min(5, Math.max(1, lvl)) - 1) / 4;
            return {
                suctionRadius: 8 + t * 5.0,
                suctionForce: 80 + t * 65,
                pushForce: 0,
                pushWidthScale: 1,
                pushLengthScale: 1,
                maxCargo: Math.round(2000 + t * 2000),
                bazookaRange: 0,
                bazookaFireRate: 0,
                bazookaExplosionRadius: 0
            };
        }
    },
    {
        id: 'bazooka',
        title: 'BAZOOKA',
        cost: 1000000,
        x: 18.0,
        z: 23.5,
        upgradeX: 24.8,
        upgradeZ: 23.5,
        accent: 0xef4444,
        maxLevel: 5,
        getUpgradeCost: (lvl) => Math.round(250000 * Math.pow(10, (lvl - 1) / 3)),
        getStats: (lvl) => {
            const t = (Math.min(5, Math.max(1, lvl)) - 1) / 4;
            return {
                suctionRadius: 0,
                suctionForce: 0,
                pushForce: 0,
                pushWidthScale: 1,
                pushLengthScale: 1,
                maxCargo: Math.round(5000 + t * 5000),
                bazookaRange: 16 + t * 14,
                bazookaFireRate: 0.75 + t * 1.25,
                bazookaExplosionRadius: 5.5 + t * 5.0
            };
        }
    }
];