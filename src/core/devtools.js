export function setupDevTools({
                                  playerState,
                                  savedUpgrades,
                                  savedTools,
                                  setMarsUnlocked,
                                  setSaturnUnlocked,
                                  hubScene,
                                  earthScene,
                                  marsScene,
                                  saturnScene,
                                  sdk,
                                  updateHUD,
                                  switchMode
                              }) {
    const isLocal =
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.hostname === '';

    if (!isLocal) return;

    const container = document.createElement('div');
    container.id = 'devtools-panel';

    Object.assign(container.style, {
        position: 'fixed',
        bottom: 'calc(14px + env(safe-area-inset-bottom))',
        left: 'calc(14px + env(safe-area-inset-left))',
        zIndex: '9999',
        background: 'rgba(10, 15, 30, 0.92)',
        border: '2px solid #38bdf8',
        borderRadius: '10px',
        padding: '8px',
        display: 'flex',
        flexDirection: 'column',
        gap: '6px',
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '12px',
        color: '#f8fafc',
        boxShadow: '0 4px 14px rgba(0,0,0,0.6)',
        pointerEvents: 'auto'
    });

    const header = document.createElement('div');
    Object.assign(header.style, {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '10px',
        fontWeight: '800',
        color: '#38bdf8',
        cursor: 'pointer'
    });
    header.innerHTML = '<span>DEVTOOLS [F2]</span><span id="dev-toggle">−</span>';
    container.appendChild(header);

    const body = document.createElement('div');
    Object.assign(body.style, {
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '5px'
    });
    container.appendChild(body);

    let collapsed = false;
    header.addEventListener('click', () => {
        collapsed = !collapsed;
        body.style.display = collapsed ? 'none' : 'grid';
        header.querySelector('#dev-toggle').textContent = collapsed ? '+' : '−';
    });

    window.addEventListener('keydown', (e) => {
        if (e.code === 'F2') {
            container.classList.toggle('hidden');
        }
    });

    function addBtn(label, bgColor, onClick) {
        const btn = document.createElement('button');
        btn.textContent = label;
        Object.assign(btn.style, {
            background: bgColor,
            color: '#ffffff',
            border: 'none',
            borderRadius: '6px',
            padding: '6px 8px',
            minHeight: '28px',
            fontSize: '11px',
            fontWeight: '800',
            cursor: 'pointer',
            whiteSpace: 'nowrap'
        });
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            onClick();
        });
        body.appendChild(btn);
    }

    function getCurrentPlanetScene() {
        const zoneTitle = document.getElementById('zone-title')?.textContent;
        if (zoneTitle === 'EARTH') return earthScene;
        if (zoneTitle === 'MARS') return marsScene;
        if (zoneTitle === 'SATURN') return saturnScene;
        return null;
    }

    function syncHubAndSave() {
        const currentMap = hubScene.getUpgradesMap();
        Object.assign(savedUpgrades, currentMap);
        const currentTools = hubScene.getToolsState();
        if (savedTools) {
            savedTools.owned = { ...currentTools.owned };
            savedTools.equipped = currentTools.equipped;
            savedTools.levels = { ...currentTools.levels };
        }
        hubScene.applyUpgradeStats(playerState);
        hubScene.refreshAllLabels(playerState.money);
        sdk.saveData('gc_upgrades', currentMap);
        sdk.saveData('gc_tools', currentTools);
        sdk.saveData('gc_money', playerState.money);
        updateHUD(false);
    }

    addBtn('+$100,000', '#16a34a', () => {
        playerState.money += 100000;
        syncHubAndSave();
    });

    addBtn('CASH = 0', '#ca8a04', () => {
        playerState.money = 0;
        syncHubAndSave();
    });

    addBtn('+1 LVL ALL', '#0ea5e9', () => {
        for (const spot of hubScene.upgradeSpots) {
            const cap = spot.maxLevel || 10;
            spot.level = Math.min(cap, spot.level + 1);
        }
        for (const uSpot of hubScene.toolUpgradeSpots) {
            if (hubScene.toolsState.owned[uSpot.toolId]) {
                const cur = hubScene.toolsState.levels[uSpot.toolId] || 1;
                hubScene.toolsState.levels[uSpot.toolId] = Math.min(uSpot.maxLevel, cur + 1);
            }
        }
        syncHubAndSave();
    });

    addBtn('+5 UPGRADES', '#0284c7', () => {
        for (const spot of hubScene.upgradeSpots) {
            const cap = spot.maxLevel || 10;
            spot.level = Math.min(cap, spot.level + 5);
        }
        for (const uSpot of hubScene.toolUpgradeSpots) {
            if (hubScene.toolsState.owned[uSpot.toolId]) {
                const cur = hubScene.toolsState.levels[uSpot.toolId] || 1;
                hubScene.toolsState.levels[uSpot.toolId] = Math.min(uSpot.maxLevel, cur + 5);
            }
        }
        syncHubAndSave();
    });

    addBtn('FILL CARGO', '#d97706', () => {
        const targetScene = getCurrentPlanetScene();
        if (!targetScene) return;

        for (let i = 0; i < targetScene.itemConfig.count && playerState.cargo < playerState.maxCargo; i++) {
            if (targetScene.active[i]) {
                targetScene.active[i] = 0;
                targetScene.remaining--;
                playerState.cargo++;
                targetScene.cargoItems.push({
                    idx: i,
                    value: targetScene.valueArr[i],
                    color: targetScene.colorHexArr[i]
                });
                targetScene.dummy.position.set(0, -100, 0);
                targetScene.dummy.scale.set(0, 0, 0);
                targetScene.dummy.updateMatrix();
                targetScene.instancedItems.setMatrixAt(i, targetScene.dummy.matrix);
            }
        }
        targetScene.instancedItems.instanceMatrix.needsUpdate = true;
        targetScene.saveWorldState();
        updateHUD(false);
    });

    addBtn('CLEAN WORLD', '#10b981', () => {
        const targetScene = getCurrentPlanetScene();
        if (!targetScene) return;

        const isFork = playerState.equippedTool === 'twin_fork';
        for (let i = 0; i < targetScene.itemConfig.count; i++) {
            if (targetScene.active[i]) {
                targetScene.active[i] = 0;
                if (isFork) {
                    playerState.money += targetScene.valueArr[i];
                } else {
                    playerState.cargo++;
                    targetScene.cargoItems.push({
                        idx: i,
                        value: targetScene.valueArr[i],
                        color: targetScene.colorHexArr[i]
                    });
                }
                targetScene.dummy.position.set(0, -100, 0);
                targetScene.dummy.scale.set(0, 0, 0);
                targetScene.dummy.updateMatrix();
                targetScene.instancedItems.setMatrixAt(i, targetScene.dummy.matrix);
            }
        }
        targetScene.remaining = 0;
        targetScene.instancedItems.instanceMatrix.needsUpdate = true;
        targetScene.saveWorldState();
        targetScene.checkWorldCleared(playerState);
        updateHUD(isFork);
    });

    addBtn('RESPAWN ORES', '#7c3aed', () => {
        playerState.cargo = 0;
        earthScene.spawnItems(true);
        if (marsScene) marsScene.spawnItems(true);
        if (saturnScene) saturnScene.spawnItems(true);
        updateHUD(false);
    });

    addBtn('RESET SAVE', '#dc2626', () => {
        sdk.clearData([
            'gc_money',
            'gc_upgrades',
            'gc_tools',
            'gc_mars_unlocked',
            'gc_saturn_unlocked',
            'gc_world_earth_v1',
            'gc_world_mars_v1',
            'gc_world_saturn_v1'
        ]);

        playerState.money = 0;
        playerState.cargo = 0;
        playerState.equippedTool = 'twin_fork';

        earthScene.cargoItems = [];
        earthScene.spawnItems(true);
        if (marsScene) {
            marsScene.cargoItems = [];
            marsScene.spawnItems(true);
        }
        if (saturnScene) {
            saturnScene.cargoItems = [];
            saturnScene.spawnItems(true);
        }

        savedUpgrades.speed = 1;
        delete savedUpgrades.suction;
        delete savedUpgrades.capacity;

        const defaultTools = {
            owned: { twin_fork: true },
            equipped: 'twin_fork',
            levels: { twin_fork: 1, basic_vac: 1, '4way_suction': 1 }
        };

        if (savedTools) {
            savedTools.owned = { ...defaultTools.owned };
            savedTools.equipped = defaultTools.equipped;
            savedTools.levels = { ...defaultTools.levels };
        }
        hubScene.toolsState.owned = { ...defaultTools.owned };
        hubScene.toolsState.equipped = defaultTools.equipped;
        hubScene.toolsState.levels = { ...defaultTools.levels };
        hubScene.applyToolState(playerState);

        if (typeof setMarsUnlocked === 'function') {
            setMarsUnlocked(false);
        }
        if (typeof setSaturnUnlocked === 'function') {
            setSaturnUnlocked(false);
        }
        hubScene.marsUnlocked = false;
        hubScene.saturnUnlocked = false;

        for (const spot of hubScene.upgradeSpots) {
            spot.level = 1;
            hubScene.resetSpotProgress(spot);
        }
        for (const spot of hubScene.toolSpots) {
            spot.wasInside = false;
            hubScene.resetSpotProgress(spot);
        }
        for (const spot of hubScene.toolUpgradeSpots) {
            hubScene.resetSpotProgress(spot);
        }

        hubScene.applyUpgradeStats(playerState);
        hubScene.refreshAllLabels(0);
        for (const p of hubScene.portals) {
            hubScene.setPortalProgressArc(p, 0);
        }

        switchMode('hub');
        updateHUD(false);
    });

    document.body.appendChild(container);
}