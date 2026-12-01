import * as THREE from 'three';
import './styles/main.css';
import { PLANETS_CONFIG } from './config/planets.js';
import { SAVE_KEYS } from './config/saveKeys.js';
import { playPopSound } from './core/audio.js';
import { setupDevTools } from './core/devtools.js';
import { InputController } from './core/input.js';
import { loadSavedProgress, saveAllProgress } from './core/saveManager.js';
import { sdk } from './core/sdk.js';
import { Vehicle } from './entities/Vehicle.js';
import { SpaceHubScene } from './scenes/hub/SpaceHubScene.js';
import { EarthLevelScene } from './scenes/planets/earth/EarthLevelScene.js';
import { JupiterLevelScene } from './scenes/planets/jupiter/JupiterLevelScene.js';
import { MarsLevelScene } from './scenes/planets/mars/MarsLevelScene.js';
import { SaturnLevelScene } from './scenes/planets/saturn/SaturnLevelScene.js';
import { HudController } from './ui/hud.js';

const HUB_HINT_TEXT = 'WASD / ZQSD / Arrows or Drag to drive • Enter a planet portal to play';

function reportCrazyGamesCompletion(percentage) {
    try {
        window.CrazyGames?.SDK?.game?.happytime?.();
        window.CrazyGames?.SDK?.game?.reportGameCompletedPercentage?.(percentage);
    } catch {}
}

async function bootstrap() {
    await sdk.init();

    const { savedMoney, savedUpgrades, savedTools, ...initialUnlocks } = loadSavedProgress();
    let marsUnlocked = initialUnlocks.marsUnlocked;
    let saturnUnlocked = initialUnlocks.saturnUnlocked;
    let jupiterUnlocked = Boolean(initialUnlocks.jupiterUnlocked || sdk.loadData(SAVE_KEYS.JUPITER_UNLOCKED, false));

    const playerState = {
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rotation: 0,
        speed: 14,
        bodyRadius: 1.45,
        suctionRadius: 0,
        suctionForce: 0,
        pushForce: 55,
        pushWidthScale: 1,
        pushLengthScale: 1,
        bazookaRange: 0,
        bazookaFireRate: 0,
        bazookaExplosionRadius: 0,
        collectRadius: 1.75,
        cargo: 0,
        maxCargo: 0,
        money: savedMoney,
        equippedTool: savedTools.equipped
    };

    const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 450);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);

    const hud = new HudController();
    const input = new InputController(sdk.isMobileOrTablet());

    const vehicle = new Vehicle();
    let activeScene = null;
    let currentMode = 'hub';

    function getActivePlanetScene() {
        if (currentMode === 'earth') return earthScene;
        if (currentMode === 'mars') return marsScene;
        if (currentMode === 'saturn') return saturnScene;
        if (currentMode === 'jupiter') return jupiterScene;
        return null;
    }

    function updateHUD(saveMoney = false) {
        hud.update(playerState, getActivePlanetScene(), saveMoney);
    }

    function persistProgress() {
        saveAllProgress({
            playerState,
            savedUpgrades,
            savedTools,
            marsUnlocked,
            saturnUnlocked,
            jupiterUnlocked,
            planetScenes: [earthScene, marsScene, saturnScene, jupiterScene]
        });
    }

    function unlockMarsWorld() {
        if (marsUnlocked) return;
        marsUnlocked = true;
        hubScene.marsUnlocked = true;
        hubScene.refreshAllLabels(playerState.money);
        sdk.saveData(SAVE_KEYS.MARS_UNLOCKED, true);
        playPopSound(1100, 0.12);
        setTimeout(() => playPopSound(1380, 0.14), 110);
        hud.showClearBanner('EARTH CLEARED!', 'MARS UNLOCKED');
        if (currentMode === 'earth') {
            hud.setHint('EARTH CLEARED! MARS UNLOCKED!');
        }
        reportCrazyGamesCompletion(25);
    }

    function unlockSaturnWorld() {
        if (saturnUnlocked) return;
        saturnUnlocked = true;
        hubScene.saturnUnlocked = true;
        hubScene.refreshAllLabels(playerState.money);
        sdk.saveData(SAVE_KEYS.SATURN_UNLOCKED, true);
        playPopSound(1150, 0.12);
        setTimeout(() => playPopSound(1450, 0.15), 110);
        hud.showClearBanner('MARS CLEARED!', 'SATURN UNLOCKED');
        if (currentMode === 'mars') {
            hud.setHint('MARS CLEARED! SATURN UNLOCKED!');
        }
        reportCrazyGamesCompletion(50);
    }

    function unlockJupiterWorld() {
        if (jupiterUnlocked) return;
        jupiterUnlocked = true;
        hubScene.jupiterUnlocked = true;
        hubScene.refreshAllLabels(playerState.money);
        sdk.saveData(SAVE_KEYS.JUPITER_UNLOCKED, true);
        playPopSound(1200, 0.12);
        setTimeout(() => playPopSound(1500, 0.15), 110);
        hud.showClearBanner('SATURN CLEARED!', 'JUPITER UNLOCKED');
        if (currentMode === 'saturn') {
            hud.setHint('SATURN CLEARED! JUPITER UNLOCKED!');
        }
        reportCrazyGamesCompletion(75);
    }

    const earthScene = new EarthLevelScene(vehicle, updateHUD, {
        ...PLANETS_CONFIG.earth,
        onWorldCleared: unlockMarsWorld
    });

    if (earthScene.remaining === 0 && earthScene.cargoItems.length === 0 && !marsUnlocked) {
        marsUnlocked = true;
        sdk.saveData(SAVE_KEYS.MARS_UNLOCKED, true);
    }

    const marsScene = new MarsLevelScene(vehicle, updateHUD, {
        ...PLANETS_CONFIG.mars,
        onWorldCleared: unlockSaturnWorld
    });

    if (marsScene.remaining === 0 && marsScene.cargoItems.length === 0 && !saturnUnlocked) {
        saturnUnlocked = true;
        sdk.saveData(SAVE_KEYS.SATURN_UNLOCKED, true);
    }

    const saturnScene = new SaturnLevelScene(vehicle, updateHUD, {
        ...PLANETS_CONFIG.saturn,
        onWorldCleared: unlockJupiterWorld
    });

    if (saturnScene.remaining === 0 && saturnScene.cargoItems.length === 0 && !jupiterUnlocked) {
        jupiterUnlocked = true;
        sdk.saveData(SAVE_KEYS.JUPITER_UNLOCKED, true);
    }

    const jupiterScene = new JupiterLevelScene(vehicle, updateHUD, {
        ...PLANETS_CONFIG.jupiter,
        onWorldCleared: () => {
            playPopSound(1250, 0.15);
            setTimeout(() => playPopSound(1560, 0.16), 120);
            hud.showClearBanner('JUPITER CLEARED!', 'ALL PLANETS COMPLETED!');
            if (currentMode === 'jupiter') {
                hud.setHint('JUPITER CLEARED! ALL PLANETS COMPLETED!');
            }
            reportCrazyGamesCompletion(100);
        }
    });

    const hubScene = new SpaceHubScene(
        vehicle,
        (levelId) => {
            if (levelId === 'earth' || levelId === 'mars' || levelId === 'saturn' || levelId === 'jupiter') {
                switchMode(levelId);
            }
        },
        (upgradesMap) => {
            Object.assign(savedUpgrades, upgradesMap);
            sdk.saveData(SAVE_KEYS.UPGRADES, upgradesMap);
            sdk.saveData(SAVE_KEYS.MONEY, playerState.money);
            updateHUD(false);
        },
        (toolsMap) => {
            savedTools.owned = { ...toolsMap.owned };
            savedTools.equipped = toolsMap.equipped;
            savedTools.levels = { ...toolsMap.levels };
            sdk.saveData(SAVE_KEYS.TOOLS, savedTools);
            sdk.saveData(SAVE_KEYS.MONEY, playerState.money);
            updateHUD(false);
        }
    );

    function getToolHint() {
        if (playerState.equippedTool === 'twin_fork') {
            return 'Push ores toward the SPACESHIP ZONE to sell';
        }
        if (playerState.equippedTool === 'bazooka') {
            return 'Auto-fires rockets at clusters ahead • Return to SPACESHIP ZONE to sell';
        }
        return 'Vacuum items and return to the SPACESHIP ZONE to sell';
    }

    function switchMode(mode) {
        currentMode = mode;
        sdk.clearContext();

        if (mode === 'hub') {
            activeScene = hubScene;
            hubScene.enter(playerState, savedUpgrades, marsUnlocked, savedTools, saturnUnlocked, jupiterUnlocked);
            hud.setModeUI('hub', HUB_HINT_TEXT);
            sdk.setContext({ zone: 'space_hub' });
        } else if (mode === 'earth') {
            activeScene = earthScene;
            earthScene.enter(playerState);
            hud.setModeUI('earth', marsUnlocked ? 'EARTH CLEARED! MARS UNLOCKED!' : getToolHint());
            sdk.setContext({ zone: 'earth' });
        } else if (mode === 'mars') {
            activeScene = marsScene;
            marsScene.enter(playerState);
            hud.setModeUI('mars', saturnUnlocked ? 'MARS CLEARED! SATURN UNLOCKED!' : getToolHint());
            sdk.setContext({ zone: 'mars' });
        } else if (mode === 'saturn') {
            activeScene = saturnScene;
            saturnScene.enter(playerState);
            hud.setModeUI('saturn', jupiterUnlocked ? 'SATURN CLEARED! JUPITER UNLOCKED!' : getToolHint());
            sdk.setContext({ zone: 'saturn' });
        } else if (mode === 'jupiter') {
            activeScene = jupiterScene;
            jupiterScene.enter(playerState);
            hud.setModeUI('jupiter', getToolHint());
            sdk.setContext({ zone: 'jupiter' });
        }
        updateHUD(false);
    }

    hud.onExitToHub(() => {
        const planetScene = getActivePlanetScene();
        if (planetScene) planetScene.releaseCargoToWorld(playerState);
        switchMode('hub');
        persistProgress();
    });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) persistProgress();
    });

    window.addEventListener('pagehide', () => {
        persistProgress();
    });

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    switchMode('hub');

    setupDevTools({
        playerState,
        savedUpgrades,
        savedTools,
        setMarsUnlocked: (val) => {
            marsUnlocked = Boolean(val);
        },
        setSaturnUnlocked: (val) => {
            saturnUnlocked = Boolean(val);
        },
        setJupiterUnlocked: (val) => {
            jupiterUnlocked = Boolean(val);
        },
        hubScene,
        earthScene,
        marsScene,
        saturnScene,
        jupiterScene,
        sdk,
        updateHUD,
        switchMode
    });

    sdk.loadingStop();
    sdk.gameplayStart();

    const clock = new THREE.Clock();

    function animate() {
        requestAnimationFrame(animate);
        const dt = Math.min(clock.getDelta(), 0.05);

        const { inputX, inputZ } = input.getMovementVector();

        if (inputX !== 0 || inputZ !== 0) {
            const mag = Math.min(1, Math.hypot(inputX, inputZ));
            const len = Math.hypot(inputX, inputZ) || 1;
            const dirX = inputX / len;
            const dirZ = inputZ / len;

            playerState.vel.x = THREE.MathUtils.lerp(playerState.vel.x, dirX * playerState.speed * mag, 12 * dt);
            playerState.vel.z = THREE.MathUtils.lerp(playerState.vel.z, dirZ * playerState.speed * mag, 12 * dt);

            const targetRot = Math.atan2(-dirX, -dirZ);
            let diff = targetRot - playerState.rotation;
            while (diff < -Math.PI) diff += Math.PI * 2;
            while (diff > Math.PI) diff -= Math.PI * 2;
            playerState.rotation += diff * 14 * dt;
        } else {
            playerState.vel.x = THREE.MathUtils.lerp(playerState.vel.x, 0, 10 * dt);
            playerState.vel.z = THREE.MathUtils.lerp(playerState.vel.z, 0, 10 * dt);
        }

        playerState.pos.x += playerState.vel.x * dt;
        playerState.pos.z += playerState.vel.z * dt;

        activeScene.update(dt, playerState);

        const isPortrait = window.innerHeight > window.innerWidth;
        const speedFactor = Math.hypot(playerState.vel.x, playerState.vel.z) / playerState.speed;
        const baseHeight = (currentMode === 'hub' ? 16 : 18) + (isPortrait ? 5 : 0);
        const baseDist = (currentMode === 'hub' ? 17 : 18) + (isPortrait ? 5 : 0);

        camera.position.x = THREE.MathUtils.lerp(camera.position.x, playerState.pos.x, 8 * dt);
        camera.position.y = THREE.MathUtils.lerp(camera.position.y, baseHeight + speedFactor * 2.5, 5 * dt);
        camera.position.z = THREE.MathUtils.lerp(camera.position.z, playerState.pos.z + baseDist + speedFactor * 2.5, 8 * dt);
        camera.lookAt(playerState.pos.x, 0.5, playerState.pos.z - 1);

        renderer.render(activeScene.scene, camera);
    }

    animate();
}

bootstrap();