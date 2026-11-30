import * as THREE from 'three';
import { sdk } from './core/sdk.js';
import { setupDevTools } from './core/devtools.js';
import { Vehicle } from './entities/Vehicle.js';
import { SpaceHubScene } from './scenes/SpaceHubScene.js';
import { EarthLevelScene } from './scenes/EarthLevelScene.js';
import { MarsLevelScene } from './scenes/MarsLevelScene.js';
import { SaturnLevelScene } from './scenes/SaturnLevelScene.js';
import { playPopSound } from './core/audio.js';

const HUB_HINT_TEXT = 'WASD / ZQSD / Arrows or Drag to drive • Enter a planet portal to play';

async function bootstrap() {
    await sdk.init();

    const isMobileDevice = sdk.isMobileOrTablet();

    const savedMoney = sdk.loadData('gc_money', 0);
    const savedUpgrades = sdk.loadData('gc_upgrades', { speed: 1 });
    const rawSavedTools = sdk.loadData('gc_tools', null);
    const savedTools = {
        owned: { twin_fork: true, ...(rawSavedTools?.owned || {}) },
        equipped: rawSavedTools?.equipped || 'twin_fork',
        levels: { twin_fork: 1, basic_vac: 1, '4way_suction': 1, ...(rawSavedTools?.levels || {}) }
    };
    let marsUnlocked = Boolean(sdk.loadData('gc_mars_unlocked', false));
    let saturnUnlocked = Boolean(sdk.loadData('gc_saturn_unlocked', false));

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
        collectRadius: 1.75,
        cargo: 0,
        maxCargo: 0,
        money: savedMoney,
        equippedTool: savedTools.equipped
    };

    const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 300);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    document.body.appendChild(renderer.domElement);

    const elMoney = document.getElementById('money');
    const elCargo = document.getElementById('cargo');
    const elMaxCargo = document.getElementById('max-cargo');
    const elStatSpeed = document.getElementById('stat-speed');
    const elStatCap = document.getElementById('stat-cap');
    const elRemaining = document.getElementById('remaining');
    const elCargoBox = document.getElementById('cargo-box');
    const elRemainingBox = document.getElementById('remaining-box');
    const elZoneTitle = document.getElementById('zone-title');
    const btnHub = document.getElementById('btn-hub');
    const hint = document.getElementById('controls-hint');

    const joystickBase = document.getElementById('joystick-base');
    const joystickKnob = document.getElementById('joystick-knob');
    const maxJoystickRadius = 34;

    const clearBanner = document.createElement('div');
    Object.assign(clearBanner.style, {
        position: 'fixed',
        top: '22%',
        left: '50%',
        transform: 'translate(-50%, -50%) scale(0.7)',
        padding: '16px 28px',
        borderRadius: '16px',
        background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.95), rgba(5, 150, 105, 0.95))',
        border: '3px solid #fde047',
        color: '#ffffff',
        fontWeight: '900',
        fontSize: 'clamp(18px, 3.5vw, 30px)',
        textAlign: 'center',
        textShadow: '0 3px 10px rgba(0,0,0,0.45)',
        boxShadow: '0 12px 32px rgba(0,0,0,0.55)',
        pointerEvents: 'none',
        zIndex: '50',
        opacity: '0',
        transition: 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.35s ease'
    });
    document.body.appendChild(clearBanner);
    let clearBannerTimeout = null;

    function showClearBanner(title, subtitle) {
        clearBanner.innerHTML = `<div>${title}</div><div style="font-size:0.62em;color:#fef08a;margin-top:4px">${subtitle}</div>`;
        clearBanner.style.opacity = '1';
        clearBanner.style.transform = 'translate(-50%, -50%) scale(1)';
        clearTimeout(clearBannerTimeout);
        clearBannerTimeout = setTimeout(() => {
            clearBanner.style.opacity = '0';
            clearBanner.style.transform = 'translate(-50%, -50%) scale(0.85)';
        }, 4000);
    }

    function formatStat(val) {
        return Number.isInteger(val) ? String(val) : val.toFixed(1);
    }

    function getActivePlanetScene() {
        if (currentMode === 'earth') return earthScene;
        if (currentMode === 'mars') return marsScene;
        if (currentMode === 'saturn') return saturnScene;
        return null;
    }

    function saveAllProgress() {
        sdk.saveData('gc_money', playerState.money);
        sdk.saveData('gc_upgrades', savedUpgrades);
        sdk.saveData('gc_tools', savedTools);
        sdk.saveData('gc_mars_unlocked', marsUnlocked);
        sdk.saveData('gc_saturn_unlocked', saturnUnlocked);
        if (earthScene.worldDirty || earthScene.cargoItems.length > 0) {
            earthScene.saveWorldState();
        }
        if (marsScene.worldDirty || marsScene.cargoItems.length > 0) {
            marsScene.saveWorldState();
        }
        if (saturnScene.worldDirty || saturnScene.cargoItems.length > 0) {
            saturnScene.saveWorldState();
        }
    }

    function updateHUD(saveMoney = false) {
        const isFork = playerState.equippedTool === 'twin_fork';
        const capValue = isFork ? 0 : playerState.maxCargo;
        elMoney.textContent = playerState.money;
        elCargo.textContent = playerState.cargo;
        elMaxCargo.textContent = capValue;
        elStatSpeed.textContent = formatStat(playerState.speed);
        elStatCap.textContent = capValue;
        const planetScene = getActivePlanetScene();
        if (planetScene) elRemaining.textContent = planetScene.remaining;
        if (saveMoney) sdk.saveData('gc_money', playerState.money);
    }

    function unlockMarsWorld() {
        if (marsUnlocked) return;
        marsUnlocked = true;
        hubScene.marsUnlocked = true;
        hubScene.refreshAllLabels(playerState.money);
        sdk.saveData('gc_mars_unlocked', true);
        playPopSound(1100, 0.12);
        setTimeout(() => playPopSound(1380, 0.14), 110);
        showClearBanner('EARTH CLEARED!', 'WORLD 2: MARS UNLOCKED IN SPACE HUB');
        if (currentMode === 'earth') {
            hint.textContent = 'EARTH CLEARED! WORLD 2: MARS UNLOCKED IN SPACE HUB!';
        }
        try {
            window.CrazyGames?.SDK?.game?.happytime?.();
            window.CrazyGames?.SDK?.game?.reportGameCompletedPercentage?.(33);
        } catch {}
    }

    function unlockSaturnWorld() {
        if (saturnUnlocked) return;
        saturnUnlocked = true;
        hubScene.saturnUnlocked = true;
        hubScene.refreshAllLabels(playerState.money);
        sdk.saveData('gc_saturn_unlocked', true);
        playPopSound(1150, 0.12);
        setTimeout(() => playPopSound(1450, 0.15), 110);
        showClearBanner('MARS CLEARED!', 'MARTIANS CELEBRATING • WORLD 3: SATURN UNLOCKED!');
        if (currentMode === 'mars') {
            hint.textContent = 'MARS CLEARED! WORLD 3: SATURN UNLOCKED IN SPACE HUB!';
        }
        try {
            window.CrazyGames?.SDK?.game?.happytime?.();
            window.CrazyGames?.SDK?.game?.reportGameCompletedPercentage?.(66);
        } catch {}
    }

    const vehicle = new Vehicle();
    let activeScene = null;
    let currentMode = 'hub';

    const earthScene = new EarthLevelScene(vehicle, updateHUD, {
        count: 10000,
        seed: 1337,
        onWorldCleared: unlockMarsWorld,
        types: [
            { name: 'gold', color: 0xffd700, value: 10, weight: 0.65 },
            { name: 'silver', color: 0xe2e8f0, value: 5, weight: 0.25 },
            { name: 'gem', color: 0x38bdf8, value: 25, weight: 0.1 }
        ]
    });

    if (earthScene.remaining === 0 && earthScene.cargoItems.length === 0 && !marsUnlocked) {
        marsUnlocked = true;
        sdk.saveData('gc_mars_unlocked', true);
    }

    const marsScene = new MarsLevelScene(vehicle, updateHUD, {
        count: 15000,
        seed: 4242,
        onWorldCleared: unlockSaturnWorld,
        types: [
            { name: 'pyrite', color: 0xf97316, value: 25, weight: 0.6 },
            { name: 'cobalt', color: 0x60a5fa, value: 55, weight: 0.28 },
            { name: 'aether', color: 0xe879f9, value: 120, weight: 0.12 }
        ]
    });

    if (marsScene.remaining === 0 && marsScene.cargoItems.length === 0 && !saturnUnlocked) {
        saturnUnlocked = true;
        sdk.saveData('gc_saturn_unlocked', true);
    }

    const saturnScene = new SaturnLevelScene(vehicle, updateHUD, {
        count: 20000,
        seed: 7777,
        onWorldCleared: () => {
            playPopSound(1250, 0.15);
            setTimeout(() => playPopSound(1560, 0.16), 120);
            showClearBanner('SATURN CLEARED!', 'ALL WORLDS COMPLETED!');
            if (currentMode === 'saturn') {
                hint.textContent = 'SATURN CLEARED! ALL WORLDS COMPLETED!';
            }
            try {
                window.CrazyGames?.SDK?.game?.happytime?.();
                window.CrazyGames?.SDK?.game?.reportGameCompletedPercentage?.(100);
            } catch {}
        },
        types: [
            { name: 'heliodor', color: 0xfacc15, value: 60, weight: 0.58 },
            { name: 'cryo_ring', color: 0x38bdf8, value: 130, weight: 0.28 },
            { name: 'starlight', color: 0xf472b6, value: 280, weight: 0.14 }
        ]
    });

    const hubScene = new SpaceHubScene(
        vehicle,
        (levelId) => {
            if (levelId === 'earth') switchMode('earth');
            else if (levelId === 'mars') switchMode('mars');
            else if (levelId === 'saturn') switchMode('saturn');
        },
        (upgradesMap) => {
            Object.assign(savedUpgrades, upgradesMap);
            sdk.saveData('gc_upgrades', upgradesMap);
            sdk.saveData('gc_money', playerState.money);
            updateHUD(false);
        },
        (toolsMap) => {
            savedTools.owned = { ...toolsMap.owned };
            savedTools.equipped = toolsMap.equipped;
            savedTools.levels = { ...toolsMap.levels };
            sdk.saveData('gc_tools', savedTools);
            sdk.saveData('gc_money', playerState.money);
            updateHUD(false);
        }
    );

    function switchMode(mode) {
        currentMode = mode;
        sdk.clearContext();

        if (mode === 'hub') {
            activeScene = hubScene;
            hubScene.enter(playerState, savedUpgrades, marsUnlocked, savedTools, saturnUnlocked);
            elZoneTitle.textContent = 'SPACE HUB';
            elCargoBox.classList.add('hidden');
            elRemainingBox.classList.add('hidden');
            btnHub.classList.add('hidden');
            hint.textContent = HUB_HINT_TEXT;
            sdk.setContext({ zone: 'space_hub' });
        } else if (mode === 'earth') {
            activeScene = earthScene;
            earthScene.enter(playerState);
            elZoneTitle.textContent = 'WORLD 1: EARTH';
            elCargoBox.classList.remove('hidden');
            elRemainingBox.classList.remove('hidden');
            btnHub.classList.remove('hidden');
            hint.textContent = marsUnlocked
                ? 'EARTH CLEARED! WORLD 2: MARS UNLOCKED IN SPACE HUB!'
                : playerState.equippedTool === 'twin_fork'
                    ? 'Push ores toward the SPACESHIP ZONE to sell'
                    : 'Vacuum items and return to the SPACESHIP ZONE to sell';
            sdk.setContext({ zone: 'level_1_earth' });
        } else if (mode === 'mars') {
            activeScene = marsScene;
            marsScene.enter(playerState);
            elZoneTitle.textContent = 'WORLD 2: MARS';
            elCargoBox.classList.remove('hidden');
            elRemainingBox.classList.remove('hidden');
            btnHub.classList.remove('hidden');
            hint.textContent = saturnUnlocked
                ? 'MARS CLEARED! WORLD 3: SATURN UNLOCKED IN SPACE HUB!'
                : playerState.equippedTool === 'twin_fork'
                    ? 'Push ores toward the SPACESHIP ZONE to sell'
                    : 'Vacuum items and return to the SPACESHIP ZONE to sell';
            sdk.setContext({ zone: 'level_2_mars' });
        } else if (mode === 'saturn') {
            activeScene = saturnScene;
            saturnScene.enter(playerState);
            elZoneTitle.textContent = 'WORLD 3: SATURN';
            elCargoBox.classList.remove('hidden');
            elRemainingBox.classList.remove('hidden');
            btnHub.classList.remove('hidden');
            hint.textContent = playerState.equippedTool === 'twin_fork'
                ? 'Push ores toward the SPACESHIP ZONE to sell'
                : 'Vacuum items and return to the SPACESHIP ZONE to sell';
            sdk.setContext({ zone: 'level_3_saturn' });
        }
        updateHUD(false);
    }

    btnHub.addEventListener('click', () => {
        const planetScene = getActivePlanetScene();
        if (planetScene) planetScene.releaseCargoToWorld(playerState);
        switchMode('hub');
        saveAllProgress();
    });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) saveAllProgress();
    });

    window.addEventListener('pagehide', () => {
        saveAllProgress();
    });

    const keys = {};
    window.addEventListener('keydown', (e) => { keys[e.code] = true; });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });

    let activePointerId = null;
    let pointerStart = { x: 0, y: 0 };
    let stickVec = { x: 0, y: 0 };

    function resetJoystick() {
        activePointerId = null;
        stickVec.x = 0;
        stickVec.y = 0;
        joystickBase.classList.add('hidden');
        joystickKnob.style.transform = 'translate(0px, 0px)';
    }

    window.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button') || e.target.closest('#devtools-panel') || activePointerId !== null) return;
        activePointerId = e.pointerId;
        pointerStart = { x: e.clientX, y: e.clientY };
        stickVec.x = 0;
        stickVec.y = 0;

        if (isMobileDevice && e.pointerType === 'touch') {
            joystickBase.style.left = `${e.clientX}px`;
            joystickBase.style.top = `${e.clientY}px`;
            joystickKnob.style.transform = 'translate(0px, 0px)';
            joystickBase.classList.remove('hidden');
        }
    });

    window.addEventListener('pointermove', (e) => {
        if (e.pointerId !== activePointerId) return;
        const dx = e.clientX - pointerStart.x;
        const dy = e.clientY - pointerStart.y;
        const dist = Math.hypot(dx, dy);

        if (dist < 6) {
            stickVec.x = 0;
            stickVec.y = 0;
            if (isMobileDevice && e.pointerType === 'touch') {
                joystickKnob.style.transform = 'translate(0px, 0px)';
            }
            return;
        }

        const clampedDist = Math.min(dist, maxJoystickRadius);
        const nx = dx / dist;
        const ny = dy / dist;
        const strength = clampedDist / maxJoystickRadius;

        stickVec.x = nx * strength;
        stickVec.y = ny * strength;

        if (isMobileDevice && e.pointerType === 'touch') {
            joystickKnob.style.transform = `translate(${nx * clampedDist}px, ${ny * clampedDist}px)`;
        }
    });

    window.addEventListener('pointerup', (e) => {
        if (e.pointerId === activePointerId) resetJoystick();
    });

    window.addEventListener('pointercancel', (e) => {
        if (e.pointerId === activePointerId) resetJoystick();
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
        hubScene,
        earthScene,
        marsScene,
        saturnScene,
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

        let inputX = 0;
        let inputZ = 0;
        if (keys['KeyW'] || keys['ArrowUp']) inputZ -= 1;
        if (keys['KeyS'] || keys['ArrowDown']) inputZ += 1;
        if (keys['KeyA'] || keys['ArrowLeft']) inputX -= 1;
        if (keys['KeyD'] || keys['ArrowRight']) inputX += 1;

        if (inputX === 0 && inputZ === 0 && (stickVec.x !== 0 || stickVec.y !== 0)) {
            inputX = stickVec.x;
            inputZ = stickVec.y;
        }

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