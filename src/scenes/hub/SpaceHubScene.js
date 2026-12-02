import * as THREE from 'three';
import { playPopSound } from '../../core/audio.js';
import { TOOLS_CONFIG } from '../../config/tools.js';
import { createDefaultToolsState } from '../../config/saveKeys.js';
import {
    makeLabelSprite,
    drawCardLabel,
    createPadStation,
    createSpeedProp,
    createToolProp,
    createUpgradeArrowProp
} from './hubBuilders.js';
import { buildHubEnvironment } from './hubEnvironment.js';
import { createRealisticPlanetPortal } from './planetPortals.js';

export class SpaceHubScene {
    constructor(vehicle, onEnterLevel, onProgressChanged, onToolsChanged) {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x03050c);
        this.vehicle = vehicle;
        this.onEnterLevel = onEnterLevel;
        this.onProgressChanged = onProgressChanged;
        this.onToolsChanged = onToolsChanged;

        this.platformHalfWidth = 42;
        this.platformHalfDepth = 30;
        this.portals = [];
        this.upgradeSpots = [];
        this.toolSpots = [];
        this.toolUpgradeSpots = [];
        this.flyingCash = [];
        this.elapsed = 0;
        this.marsUnlocked = false;
        this.saturnUnlocked = false;
        this.jupiterUnlocked = false;

        this.toolsState = createDefaultToolsState();

        this.cashGeo = new THREE.BoxGeometry(0.55, 0.06, 0.3);
        this.cashMat = new THREE.MeshBasicMaterial({ color: 0x2ecc71 });

        const env = buildHubEnvironment(this.scene, this.platformHalfWidth, this.platformHalfDepth);
        this.stars = env.stars;
        this.galaxy = env.galaxy;
        this.thrusters = env.thrusters;
        this.holoRings = env.holoRings;

        this.setupNorthPortals();
        this.setupStations();
    }

    setupNorthPortals() {
        const startX = -32.4;
        const spacing = 7.2;
        const zPos = -20;

        const worlds = [
            { id: 'earth', name: 'EARTH', color: 0x2ecc71, emissive: 0x2980b9, locked: false, comingSoon: false },
            { id: 'mars', name: 'MARS', color: 0xe67e22, emissive: 0xc0392b, locked: true, comingSoon: false },
            { id: 'saturn', name: 'SATURN', color: 0xfacc15, emissive: 0xd97706, locked: true, comingSoon: false, hasRing: true },
            { id: 'jupiter', name: 'JUPITER', color: 0xf59e0b, emissive: 0xb45309, locked: true, comingSoon: false },
            ...Array.from({ length: 6 }, (_, idx) => ({
                id: `coming_soon_${idx + 5}`,
                name: 'LOCKED',
                color: 0x64748b,
                emissive: 0x334155,
                locked: true,
                comingSoon: true
            }))
        ];

        worlds.forEach((cfg, index) => {
            const x = startX + index * spacing;

            if (cfg.comingSoon) {
                const group = new THREE.Group();
                group.position.set(x, 0.08, zPos);

                const basePlinth = new THREE.Mesh(
                    new THREE.CylinderGeometry(2.5, 2.75, 0.1, 36),
                    new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.35 })
                );
                basePlinth.position.y = 0.05;
                group.add(basePlinth);

                const pad = new THREE.Mesh(
                    new THREE.RingGeometry(2.2, 2.65, 40),
                    new THREE.MeshBasicMaterial({ color: 0x475569, side: THREE.DoubleSide })
                );
                pad.rotation.x = -Math.PI / 2;
                pad.position.y = 0.11;
                group.add(pad);

                const innerDisc = new THREE.Mesh(
                    new THREE.CircleGeometry(2.18, 40),
                    new THREE.MeshBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
                );
                innerDisc.rotation.x = -Math.PI / 2;
                innerDisc.position.y = 0.105;
                group.add(innerDisc);

                const label = makeLabelSprite('COMING SOON', '#94a3b8', 512, 110);
                label.position.set(0, 1.35, 0);
                label.scale.set(5.4, 1.2, 1);
                drawCardLabel(label, 'LOCKED', 'COMING SOON', 'rgba(148,163,184,0.28)', '#94a3b8', 24, 24);
                group.add(label);

                this.scene.add(group);
                return;
            }

            const portalVisuals = createRealisticPlanetPortal(cfg);
            const group = portalVisuals.group;
            group.position.set(x, 0.08, zPos);

            const progressArc = new THREE.Mesh(
                new THREE.RingGeometry(2.3, 2.65, 48, 1, 0, 0.01),
                new THREE.MeshBasicMaterial({ color: 0x2ecc71, side: THREE.DoubleSide })
            );
            progressArc.rotation.x = -Math.PI / 2;
            progressArc.position.y = 0.18;
            progressArc.visible = false;
            group.add(progressArc);

            const label = makeLabelSprite(cfg.name, '#ffffff', 512, 110);
            label.position.set(0, 4.9, 0);
            label.scale.set(6.0, 1.35, 1);
            group.add(label);

            this.scene.add(group);
            this.portals.push({
                ...cfg,
                x,
                z: zPos,
                pad: portalVisuals.pad,
                progressArc,
                planet: portalVisuals.planet,
                clouds: portalVisuals.clouds,
                saturnRing: portalVisuals.saturnRing,
                holoOrbitRing: portalVisuals.holoOrbitRing,
                setUnlockedState: portalVisuals.setUnlockedState,
                label,
                radius: 2.75
            });
        });
    }

    setupStations() {
        const speedStation = createPadStation({ x: -20.5, z: 2.0, radius: 2.65, accent: 0xfacc15, labelScale: [6.5, 1.65] });
        const speedProp = createSpeedProp();
        speedProp.position.y = 0.65;
        speedStation.group.add(speedProp);
        this.scene.add(speedStation.group);

        this.upgradeSpots.push({
            key: 'speed',
            title: 'SPEED',
            x: -20.5,
            z: 2.0,
            radius: 2.65,
            maxLevel: 10,
            level: 1,
            holdTimer: 0,
            streakCount: 0,
            getCost: (lvl) => Math.round(100 * Math.pow(1.70, lvl - 1)),
            progressArc: speedStation.progressArc,
            prop: speedProp,
            baseY: 0.65,
            labelSprite: speedStation.labelSprite
        });

        for (const cfg of TOOLS_CONFIG) {
            const toolSt = createPadStation({ x: cfg.x, z: cfg.z, radius: 2.55, accent: cfg.accent });
            const toolProp = createToolProp(cfg.id);
            toolProp.position.y = 0.62;
            toolSt.group.add(toolProp);
            this.scene.add(toolSt.group);
            this.toolSpots.push({
                ...cfg,
                radius: 2.55,
                holdTimer: 0,
                wasInside: false,
                progressArc: toolSt.progressArc,
                prop: toolProp,
                baseY: 0.62,
                labelSprite: toolSt.labelSprite
            });

            const linkW = Math.abs(cfg.upgradeX - cfg.x) - 2.55 - 2.15 + 0.4;
            if (linkW > 0.2) {
                const link = new THREE.Mesh(
                    new THREE.BoxGeometry(linkW, 0.06, 0.35),
                    new THREE.MeshBasicMaterial({ color: cfg.accent, transparent: true, opacity: 0.55 })
                );
                link.position.set((cfg.x + cfg.upgradeX) / 2, 0.11, cfg.z);
                this.scene.add(link);
            }

            const upgSt = createPadStation({ x: cfg.upgradeX, z: cfg.upgradeZ, radius: 2.15, accent: cfg.accent, labelY: 3.35, labelScale: [5.6, 1.4] });
            const upgProp = createUpgradeArrowProp(cfg.accent);
            upgProp.position.y = 0.95;
            upgSt.group.add(upgProp);
            this.scene.add(upgSt.group);
            this.toolUpgradeSpots.push({
                toolId: cfg.id,
                x: cfg.upgradeX,
                z: cfg.upgradeZ,
                radius: 2.15,
                maxLevel: cfg.maxLevel,
                getCost: cfg.getUpgradeCost,
                holdTimer: 0,
                streakCount: 0,
                progressArc: upgSt.progressArc,
                prop: upgProp,
                baseY: 0.95,
                labelSprite: upgSt.labelSprite
            });
        }
    }

    refreshAllLabels(money) {
        for (const s of this.upgradeSpots) {
            const max = s.level >= s.maxLevel;
            const cost = max ? 0 : s.getCost(s.level);
            const ok = !max && money >= cost;
            drawCardLabel(s.labelSprite, `${s.title} • LVL ${s.level}/${s.maxLevel}`, max ? 'MAX' : `$${cost.toLocaleString()}`, max ? '#facc15' : ok ? '#38bdf8' : 'rgba(255,255,255,0.18)', max ? '#facc15' : ok ? '#2ecc71' : '#f87171', 32, 34);
        }
        for (const t of this.toolSpots) {
            const owned = Boolean(this.toolsState.owned[t.id]);
            const eq = this.toolsState.equipped === t.id;
            const ok = !owned && money >= t.cost;
            const lvl = this.toolsState.levels[t.id] || 1;
            drawCardLabel(
                t.labelSprite,
                owned ? `${t.title} • LVL ${lvl}` : t.title,
                eq ? 'EQUIPPED' : owned ? 'STEP TO EQUIP' : `$${t.cost.toLocaleString()}`,
                eq ? '#2ecc71' : owned ? '#facc15' : ok ? '#c084fc' : 'rgba(255,255,255,0.18)',
                eq ? '#2ecc71' : owned ? '#facc15' : ok ? '#2ecc71' : '#f87171',
                28,
                31
            );
        }
        for (const u of this.toolUpgradeSpots) {
            const owned = Boolean(this.toolsState.owned[u.toolId]);
            const lvl = this.toolsState.levels[u.toolId] || 1;
            const max = lvl >= u.maxLevel;
            const cost = max ? 0 : u.getCost(lvl);
            const ok = owned && !max && money >= cost;
            drawCardLabel(
                u.labelSprite,
                `UPGRADE • LVL ${lvl}/${u.maxLevel}`,
                !owned ? 'LOCKED' : max ? 'MAX' : `$${cost.toLocaleString()}`,
                !owned ? 'rgba(148,163,184,0.25)' : max ? '#facc15' : ok ? '#38bdf8' : 'rgba(255,255,255,0.18)',
                !owned ? '#94a3b8' : max ? '#facc15' : ok ? '#2ecc71' : '#f87171',
                28,
                31
            );
        }
        for (const p of this.portals) {
            if (p.id === 'earth') {
                p.setUnlockedState(true);
                drawCardLabel(p.label, 'EARTH', 'ENTER', '#34d399', '#34d399', 26, 24);
            } else if (p.id === 'mars') {
                p.locked = !this.marsUnlocked;
                p.setUnlockedState(this.marsUnlocked);
                drawCardLabel(
                    p.label,
                    'MARS',
                    this.marsUnlocked ? 'ENTER' : 'CLEAR EARTH',
                    this.marsUnlocked ? '#fb923c' : '#94a3b8',
                    this.marsUnlocked ? '#fb923c' : '#f87171',
                    26,
                    24
                );
            } else if (p.id === 'saturn') {
                p.locked = !this.saturnUnlocked;
                p.setUnlockedState(this.saturnUnlocked);
                drawCardLabel(
                    p.label,
                    'SATURN',
                    this.saturnUnlocked ? 'ENTER' : 'CLEAR MARS',
                    this.saturnUnlocked ? '#facc15' : '#94a3b8',
                    this.saturnUnlocked ? '#facc15' : '#f87171',
                    26,
                    24
                );
            } else if (p.id === 'jupiter') {
                p.locked = !this.jupiterUnlocked;
                p.setUnlockedState(this.jupiterUnlocked);
                drawCardLabel(
                    p.label,
                    'JUPITER',
                    this.jupiterUnlocked ? 'ENTER' : 'CLEAR SATURN',
                    this.jupiterUnlocked ? '#f59e0b' : '#94a3b8',
                    this.jupiterUnlocked ? '#f59e0b' : '#f87171',
                    26,
                    24
                );
            }
        }
    }

    setArc(arcMesh, radius, pct) {
        if (!arcMesh) return;
        if (pct <= 0.001) {
            arcMesh.visible = false;
            return;
        }
        arcMesh.visible = true;
        arcMesh.geometry.dispose();
        arcMesh.geometry = new THREE.RingGeometry(radius - 0.45, radius - 0.14, 40, 1, 0, Math.min(Math.PI * 2, pct * Math.PI * 2));
    }

    resetSpotProgress(spot) {
        spot.holdTimer = 0;
        if ('streakCount' in spot) spot.streakCount = 0;
        spot.progressArc.visible = false;
    }

    setPortalProgressArc(portal, pct) {
        this.setArc(portal.progressArc, portal.radius, pct);
    }

    spawnFlyingCash(startPos, targetPos, count = 4) {
        for (let b = 0; b < count; b++) {
            const mesh = new THREE.Mesh(this.cashGeo, this.cashMat);
            mesh.position.copy(startPos);
            this.scene.add(mesh);
            this.flyingCash.push({ mesh, start: startPos.clone(), target: targetPos.clone(), progress: 0 });
        }
    }

    applyUpgradeStats(playerState) {
        const speedLvl = Math.min(10, Math.max(1, this.upgradeSpots[0]?.level || 1));
        playerState.speed = 14 + 6 * ((speedLvl - 1) / 9);

        const cfg = TOOLS_CONFIG.find((t) => t.id === (this.toolsState.equipped || 'twin_fork')) || TOOLS_CONFIG[0];
        const lvl = Math.min(cfg.maxLevel, Math.max(1, this.toolsState.levels[cfg.id] || 1));
        Object.assign(playerState, cfg.getStats(lvl));
        this.vehicle.setForkScale(playerState.pushWidthScale || 1, playerState.pushLengthScale || 1);
    }

    applyToolState(playerState) {
        const activeTool = this.toolsState.equipped || 'twin_fork';
        this.toolsState.equipped = activeTool;
        playerState.equippedTool = activeTool;
        this.vehicle.setEquippedTool(activeTool);
        this.applyUpgradeStats(playerState);
    }

    enter(playerState, savedUpgrades = null, marsUnlocked = false, savedTools = null, saturnUnlocked = false, jupiterUnlocked = false) {
        this.marsUnlocked = Boolean(marsUnlocked);
        this.saturnUnlocked = Boolean(saturnUnlocked);
        this.jupiterUnlocked = Boolean(jupiterUnlocked);

        if (savedUpgrades?.speed) {
            this.upgradeSpots[0].level = Math.min(10, Math.max(1, savedUpgrades.speed));
        }
        this.toolsState.owned = { twin_fork: true, ...(savedTools?.owned || {}) };
        this.toolsState.equipped = this.toolsState.owned[savedTools?.equipped] ? savedTools.equipped : 'twin_fork';
        this.toolsState.levels = {
            twin_fork: 1,
            basic_vac: 1,
            '4way_suction': 1,
            double_sword: 1,
            bazooka: 1,
            ...(savedTools?.levels || {})
        };

        this.applyToolState(playerState);
        playerState.pos.set(0, 0.08, 7);
        playerState.vel.set(0, 0, 0);
        playerState.rotation = 0;
        this.vehicle.setSuctionRadius(0);
        this.vehicle.group.position.copy(playerState.pos);
        this.scene.add(this.vehicle.group);

        for (const s of [...this.upgradeSpots, ...this.toolSpots, ...this.toolUpgradeSpots]) this.resetSpotProgress(s);
        for (const t of this.toolSpots) t.wasInside = false;
        for (const p of this.portals) this.setPortalProgressArc(p, 0);
        this.refreshAllLabels(playerState.money);
    }

    getUpgradesMap() {
        return { speed: this.upgradeSpots[0].level };
    }

    getToolsState() {
        return { owned: { ...this.toolsState.owned }, equipped: this.toolsState.equipped, levels: { ...this.toolsState.levels } };
    }

    getHoldDuration(streak) {
        return streak === 0 ? 1.2 : streak === 1 ? 0.45 : streak < 5 ? 0.25 : 0.12;
    }

    processLevelSpot(spot, dt, playerState, isEligible, getLvl, setLvl, onBought) {
        const lvl = getLvl();
        const isMax = lvl >= spot.maxLevel;
        const cost = isMax ? 0 : spot.getCost(lvl);
        const dist = Math.hypot(playerState.pos.x - spot.x, playerState.pos.z - spot.z);

        if (isEligible && !isMax && dist < spot.radius && playerState.money >= cost) {
            const req = this.getHoldDuration(spot.streakCount);
            spot.holdTimer += dt;
            this.setArc(spot.progressArc, spot.radius, spot.holdTimer / req);

            if (spot.holdTimer >= req) {
                spot.holdTimer = 0;
                spot.streakCount += 1;
                playerState.money -= cost;
                const nextLvl = lvl + 1;
                setLvl(nextLvl);
                this.applyUpgradeStats(playerState);
                playPopSound(Math.min(1400, 920 + spot.streakCount * 40), 0.08);
                this.spawnFlyingCash(new THREE.Vector3(playerState.pos.x, 1.2, playerState.pos.z), new THREE.Vector3(spot.x, 1.3, spot.z), 4);
                this.refreshAllLabels(playerState.money);
                onBought();
                if (nextLvl >= spot.maxLevel || playerState.money < spot.getCost(nextLvl)) this.resetSpotProgress(spot);
                else this.setArc(spot.progressArc, spot.radius, 0);
            }
        } else if (spot.holdTimer > 0 || spot.progressArc.visible) {
            this.resetSpotProgress(spot);
        }
    }

    update(dt, playerState) {
        this.elapsed += dt;
        if (this.stars) this.stars.rotation.y += dt * 0.008;
        if (this.galaxy) this.galaxy.rotation.y = (this.galaxy.rotation.y - dt * 0.025) % (Math.PI * 2);
        this.thrusters.forEach((t, i) => t.scale.setScalar(0.94 + Math.sin(this.elapsed * 14 + i) * 0.06));
        this.holoRings.forEach((h, i) => { h.material.color.setScalar(0.88 + Math.sin(this.elapsed * 4 + i) * 0.12); });

        const maxX = this.platformHalfWidth - 2.4;
        const maxZ = this.platformHalfDepth - 2.4;
        playerState.pos.x = Math.max(-maxX, Math.min(maxX, playerState.pos.x));
        playerState.pos.z = Math.max(-maxZ, Math.min(maxZ, playerState.pos.z));
        playerState.pos.y = 0.08;
        this.vehicle.group.position.copy(playerState.pos);
        this.vehicle.group.rotation.y = playerState.rotation;

        for (let i = 0; i < this.portals.length; i++) {
            const p = this.portals[i];
            p.planet.rotation.y += dt * 0.35;
            p.planet.position.y = 2.55 + Math.sin(this.elapsed * 1.8 + i * 1.4) * 0.08;
            if (p.clouds) p.clouds.rotation.y += dt * 0.16;
            if (p.saturnRing) p.saturnRing.rotation.z += dt * 0.08;
            if (p.holoOrbitRing) {
                p.holoOrbitRing.position.y = 0.45 + Math.sin(this.elapsed * 2.2 + i) * 0.14;
            }
            const d = Math.hypot(playerState.pos.x - p.x, playerState.pos.z - p.z);
            if (!p.locked && d < p.radius) return this.onEnterLevel(p.id);
        }

        for (const s of this.upgradeSpots) {
            s.prop.rotation.y += dt * 1.6;
            s.prop.position.y = (s.baseY ?? 0.65) + Math.sin(this.elapsed * 3 + s.z) * 0.12;
            this.processLevelSpot(s, dt, playerState, true, () => s.level, (v) => { s.level = v; }, () => this.onProgressChanged(this.getUpgradesMap()));
        }

        for (const s of this.toolSpots) {
            s.prop.rotation.y += dt * 1.6;
            s.prop.position.y = (s.baseY ?? 0.62) + Math.sin(this.elapsed * 3 + s.z) * 0.12;
            const inside = Math.hypot(playerState.pos.x - s.x, playerState.pos.z - s.z) < s.radius;
            const owned = Boolean(this.toolsState.owned[s.id]);

            if (owned) {
                if (inside && !s.wasInside && this.toolsState.equipped !== s.id) {
                    this.toolsState.equipped = s.id;
                    this.applyToolState(playerState);
                    playPopSound(1100, 0.07);
                    this.refreshAllLabels(playerState.money);
                    this.onToolsChanged?.(this.getToolsState());
                }
                if (s.holdTimer > 0 || s.progressArc.visible) this.resetSpotProgress(s);
            } else if (inside && playerState.money >= s.cost) {
                const req = this.getHoldDuration(0);
                s.holdTimer += dt;
                this.setArc(s.progressArc, s.radius, s.holdTimer / req);
                if (s.holdTimer >= req) {
                    this.resetSpotProgress(s);
                    playerState.money -= s.cost;
                    this.toolsState.owned[s.id] = true;
                    this.toolsState.equipped = s.id;
                    this.applyToolState(playerState);
                    playPopSound(1250, 0.09);
                    this.spawnFlyingCash(new THREE.Vector3(playerState.pos.x, 1.2, playerState.pos.z), new THREE.Vector3(s.x, 1.3, s.z), 6);
                    this.refreshAllLabels(playerState.money);
                    this.onToolsChanged?.(this.getToolsState());
                }
            } else if (s.holdTimer > 0 || s.progressArc.visible) {
                this.resetSpotProgress(s);
            }
            s.wasInside = inside;
        }

        for (const u of this.toolUpgradeSpots) {
            u.prop.rotation.y += dt * 1.8;
            u.prop.position.y = (u.baseY ?? 0.95) + Math.sin(this.elapsed * 3.4 + u.z) * 0.12;
            this.processLevelSpot(
                u,
                dt,
                playerState,
                Boolean(this.toolsState.owned[u.toolId]),
                () => this.toolsState.levels[u.toolId] || 1,
                (v) => { this.toolsState.levels[u.toolId] = v; },
                () => this.onToolsChanged?.(this.getToolsState())
            );
        }

        for (let i = this.flyingCash.length - 1; i >= 0; i--) {
            const item = this.flyingCash[i];
            item.progress += dt * 3.0;
            const t = Math.min(1, item.progress);
            item.mesh.position.lerpVectors(item.start, item.target, t);
            item.mesh.position.y += Math.sin(t * Math.PI) * 2.0;
            item.mesh.rotation.y += dt * 14;
            item.mesh.rotation.x += dt * 8;
            if (t >= 1) {
                this.scene.remove(item.mesh);
                this.flyingCash.splice(i, 1);
            }
        }
    }
}