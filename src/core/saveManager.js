import { ALL_SAVE_KEYS, SAVE_KEYS, createDefaultToolsState } from '../config/saveKeys.js';
import { sdk } from './sdk.js';

export function loadSavedProgress() {
    const savedMoney = sdk.loadData(SAVE_KEYS.MONEY, 0);
    const savedUpgrades = sdk.loadData(SAVE_KEYS.UPGRADES, { speed: 1 });
    const rawSavedTools = sdk.loadData(SAVE_KEYS.TOOLS, null);
    const defaults = createDefaultToolsState();
    const savedTools = {
        owned: { ...defaults.owned, ...(rawSavedTools?.owned || {}) },
        equipped: rawSavedTools?.equipped || defaults.equipped,
        levels: { ...defaults.levels, ...(rawSavedTools?.levels || {}) }
    };
    const marsUnlocked = Boolean(sdk.loadData(SAVE_KEYS.MARS_UNLOCKED, false));
    const saturnUnlocked = Boolean(sdk.loadData(SAVE_KEYS.SATURN_UNLOCKED, false));
    const jupiterUnlocked = Boolean(sdk.loadData(SAVE_KEYS.JUPITER_UNLOCKED, false));

    return { savedMoney, savedUpgrades, savedTools, marsUnlocked, saturnUnlocked, jupiterUnlocked };
}

export function saveAllProgress({ playerState, savedUpgrades, savedTools, marsUnlocked, saturnUnlocked, jupiterUnlocked, planetScenes }) {
    sdk.saveData(SAVE_KEYS.MONEY, playerState.money);
    sdk.saveData(SAVE_KEYS.UPGRADES, savedUpgrades);
    sdk.saveData(SAVE_KEYS.TOOLS, savedTools);
    sdk.saveData(SAVE_KEYS.MARS_UNLOCKED, marsUnlocked);
    sdk.saveData(SAVE_KEYS.SATURN_UNLOCKED, saturnUnlocked);
    sdk.saveData(SAVE_KEYS.JUPITER_UNLOCKED, jupiterUnlocked);

    for (const scene of planetScenes) {
        if (scene && (scene.worldDirty || scene.cargoItems.length > 0)) {
            scene.saveWorldState();
        }
    }
}

export function clearAllSaves() {
    sdk.clearData(ALL_SAVE_KEYS);
}