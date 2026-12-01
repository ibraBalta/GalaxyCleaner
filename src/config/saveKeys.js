export const SAVE_KEYS = {
    MONEY: 'gc_money',
    UPGRADES: 'gc_upgrades',
    TOOLS: 'gc_tools',
    MARS_UNLOCKED: 'gc_mars_unlocked',
    SATURN_UNLOCKED: 'gc_saturn_unlocked',
    JUPITER_UNLOCKED: 'gc_jupiter_unlocked',
    WORLD_EARTH: 'gc_world_earth_v1',
    WORLD_MARS: 'gc_world_mars_v1',
    WORLD_SATURN: 'gc_world_saturn_ring_v1',
    WORLD_JUPITER: 'gc_world_jupiter_v1'
};

export const ALL_SAVE_KEYS = [
    SAVE_KEYS.MONEY,
    SAVE_KEYS.UPGRADES,
    SAVE_KEYS.TOOLS,
    SAVE_KEYS.MARS_UNLOCKED,
    SAVE_KEYS.SATURN_UNLOCKED,
    SAVE_KEYS.JUPITER_UNLOCKED,
    SAVE_KEYS.WORLD_EARTH,
    SAVE_KEYS.WORLD_MARS,
    SAVE_KEYS.WORLD_SATURN,
    SAVE_KEYS.WORLD_JUPITER,
    'gc_world_saturn_v1'
];

export function createDefaultToolsState() {
    return {
        owned: { twin_fork: true },
        equipped: 'twin_fork',
        levels: { twin_fork: 1, basic_vac: 1, '4way_suction': 1, bazooka: 1 }
    };
}