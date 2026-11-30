import * as THREE from 'three';
import { playPopSound } from '../core/audio.js';
import {
    TOOLS_CONFIG,
    makeLabelSprite,
    drawCardLabel,
    createPadStation,
    createSpeedProp,
    createToolProp,
    createUpgradeArrowProp
} from './hubBuilders.js';

export { TOOLS_CONFIG };

export class SpaceHubScene {
    constructor(vehicle, onEnterLevel, onProgressChanged, onUnlockMars, onToolsChanged) {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x03050c);
        this.vehicle = vehicle;
        this.onEnterLevel = onEnterLevel;
        this.onProgressChanged = onProgressChanged;
        this.onUnlockMars = onUnlockMars;
        this.onToolsChanged = onToolsChanged;

        this.platformHalfSize = 30;
        this.portals = [];
        this.upgradeSpots = [];
        this.toolSpots = [];
        this.toolUpgradeSpots = [];
        this.flyingCash = [];
        this.beacons = [];
        this.elapsed = 0;
        this.marsUnlocked = false;
        this.marsUnlockCost = 10000;
        this.marsHoldTimer = 0;

        this.toolsState = {
            owned: { twin_fork: true },
            equipped: 'twin_fork',
            levels: { twin_fork: 1, basic_vac: 1, '4way_suction': 1 }
        };

        this.setupEnvironment();
        this.setupNorthPortals();
        this.setupStations();
    }

    setupEnvironment() {
        this.scene.add(new THREE.AmbientLight(0xdbeafe, 1.05));
        const dir = new THREE.DirectionalLight(0xe0f2fe, 1.65);
        dir.position.set(20, 38, 22);
        this.scene.add(dir);

        for (const [col, int, dist, x, y, z] of [
            [0x38bdf8, 2.2, 46, -18, 7, 0],
            [0xffffff, 2.8, 34, 19.5, 5.2, 0],
            [0x34d399, 1.8, 38, 0, 7, -18],
            [0x93c5fd, 1.5, 35, 0, 9, 4]
        ]) {
            const pt = new THREE.PointLight(col, int, dist);
            pt.position.set(x, y, z);
            this.scene.add(pt);
        }

        const makeStars = (count, spread, ySpread, size, opacity = 1, spiral = false) => {
            const geo = new THREE.BufferGeometry();
            const pos = new Float32Array(count * 3);
            const col = new Float32Array(count * 3);
            for (let i = 0; i < count; i++) {
                if (spiral) {
                    const d = Math.random() * 42;
                    const a = (i % 3) * ((Math.PI * 2) / 3) + d * 0.14 + (Math.random() - 0.5) * 0.5;
                    pos.set([Math.cos(a) * d - 65, -18 + (Math.random() - 0.5) * 3, Math.sin(a) * d - 78], i * 3);
                    const m = d / 42;
                    col.set([0.4 + m * 0.5, 0.2 + (1 - m) * 0.6, 0.95], i * 3);
                } else {
                    let x, z;
                    do {
                        x = (Math.random() - 0.5) * spread;
                        z = (Math.random() - 0.5) * spread;
                    } while (Math.abs(x) < this.platformHalfSize + 14 && Math.abs(z) < this.platformHalfSize + 14);
                    pos.set([x, (Math.random() - 0.35) * ySpread, z], i * 3);
                    const t = Math.random();
                    col.set([t > 0.7 ? 0.75 : 1, t > 0.3 ? 0.88 : 0.96, 1], i * 3);
                }
            }
            geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
            geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
            const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size, vertexColors: true, transparent: opacity < 1, opacity }));
            this.scene.add(pts);
            return pts;
        };

        this.stars = makeStars(2600, 320, 110, 0.7);
        this.galaxy = makeStars(1800, 0, 0, 0.75, 0.85, true);

        const size = this.platformHalfSize * 2;
        const hull = new THREE.Mesh(
            new THREE.BoxGeometry(size, 1.1, size),
            new THREE.MeshStandardMaterial({ color: 0x27364f, roughness: 0.42, metalness: 0.55 })
        );
        hull.position.y = -0.55;
        this.scene.add(hull);

        const deck = new THREE.Mesh(
            new THREE.BoxGeometry(size - 5, 0.08, size - 5),
            new THREE.MeshStandardMaterial({ color: 0x334663, roughness: 0.48, metalness: 0.42 })
        );
        deck.position.y = 0.04;
        this.scene.add(deck);

        const spawnPad = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.95, 48), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
        spawnPad.rotation.x = -Math.PI / 2;
        spawnPad.position.set(0, 0.09, 7);
        this.scene.add(spawnPad);

        const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.75, roughness: 0.28 });
        const neonMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        const t = 0.65, h = 0.45, p = this.platformHalfSize - t / 2;
        for (const [w, d, x, z] of [[size, t, 0, -p], [size, t, 0, p], [t, size, -p, 0], [t, size, p, 0]]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), railMat);
            rail.position.set(x, h / 2, z);
            this.scene.add(rail);
            const neon = new THREE.Mesh(new THREE.BoxGeometry(w > d ? w - 1.2 : 0.16, 0.08, d > w ? d - 1.2 : 0.16), neonMat);
            neon.position.set(x, h + 0.04, z);
            this.scene.add(neon);
        }

        const c = this.platformHalfSize - 1.4;
        for (const [cx, cz] of [[-c, -c], [c, -c], [-c, c], [c, c]]) {
            const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 2.4, 12), railMat);
            pillar.position.set(cx, 1.2, cz);
            this.scene.add(pillar);
            const orb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 16), neonMat);
            orb.position.set(cx, 2.65, cz);
            this.scene.add(orb);
            this.beacons.push(orb);
        }
    }

    setupNorthPortals() {
        const worlds = [
            { id: 'earth', name: 'WORLD 1: EARTH', x: -6.5, z: -20, color: 0x2ecc71, emissive: 0x2980b9, locked: false },
            { id: 'mars', name: 'WORLD 2: MARS', x: 6.5, z: -20, color: 0xe67e22, emissive: 0xc0392b, locked: true }
        ];

        for (const cfg of worlds) {
            const group = new THREE.Group();
            group.position.set(cfg.x, 0.08, cfg.z);

            const pad = new THREE.Mesh(
                new THREE.RingGeometry(2.5, 3.05, 40),
                new THREE.MeshBasicMaterial({ color: cfg.locked ? 0xf97316 : cfg.color, side: THREE.DoubleSide })
            );
            pad.rotation.x = -Math.PI / 2;
            pad.position.y = 0.03;
            group.add(pad);

            const progressArc = new THREE.Mesh(
                new THREE.RingGeometry(2.5, 2.81, 40, 1, 0, 0.01),
                new THREE.MeshBasicMaterial({ color: 0x2ecc71, side: THREE.DoubleSide })
            );
            progressArc.rotation.x = -Math.PI / 2;
            progressArc.position.y = 0.05;
            progressArc.visible = false;
            group.add(progressArc);

            const planet = new THREE.Mesh(
                new THREE.IcosahedronGeometry(1.5, 2),
                new THREE.MeshStandardMaterial({
                    color: cfg.locked ? 0x9a3412 : cfg.color,
                    emissive: cfg.locked ? 0x7c2d12 : cfg.emissive,
                    emissiveIntensity: 0.35,
                    roughness: 0.4
                })
            );
            planet.position.y = 2.55;
            group.add(planet);

            const label = makeLabelSprite(cfg.name, '#ffffff', 512, 110);
            label.position.set(0, 4.8, 0);
            label.scale.set(6.8, 1.5, 1);
            group.add(label);

            this.scene.add(group);
            this.portals.push({ ...cfg, pad, progressArc, planet, label, radius: 2.95 });
        }
    }

    setupStations() {
        const speedStation = createPadStation({ x: -20.5, z: -4.0, radius: 2.65, accent: 0xfacc15, labelScale: [6.5, 1.65] });
        const speedProp = createSpeedProp();
        speedProp.position.y = 0.65;
        speedStation.group.add(speedProp);
        this.scene.add(speedStation.group);

        this.upgradeSpots.push({
            key: 'speed',
            title: 'SPEED',
            x: -20.5,
            z: -4.0,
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
                const link = new THREE.Mesh(new THREE.BoxGeometry(linkW, 0.06, 0.35), new THREE.MeshBasicMaterial({ color: cfg.accent, transparent: true, opacity: 0.55 }));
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
                drawCardLabel(p.label, 'WORLD 1: EARTH', 'ENTER', '#34d399', '#34d399', 28, 24);
            } else {
                p.locked = !this.marsUnlocked;
                p.pad.material.color.setHex(this.marsUnlocked ? p.color : 0xf97316);
                p.planet.material.color.setHex(this.marsUnlocked ? p.color : 0x9a3412);
                p.planet.material.emissive.setHex(this.marsUnlocked ? p.emissive : 0x7c2d12);
                p.planet.material.emissiveIntensity = this.marsUnlocked ? 0.45 : 0.2;
                const ok = money >= this.marsUnlockCost;
                drawCardLabel(
                    p.label,
                    'WORLD 2: MARS',
                    this.marsUnlocked ? 'ENTER' : `UNLOCK $${this.marsUnlockCost.toLocaleString()}`,
                    this.marsUnlocked ? '#fb923c' : ok ? '#2ecc71' : '#94a3b8',
                    this.marsUnlocked ? '#fb923c' : ok ? '#2ecc71' : '#f87171',
                    28,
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
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.3), new THREE.MeshBasicMaterial({ color: 0x2ecc71 }));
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

    enter(playerState, savedUpgrades = null, marsUnlocked = false, savedTools = null) {
        this.marsUnlocked = Boolean(marsUnlocked);
        this.marsHoldTimer = 0;

        if (savedUpgrades?.speed) {
            this.upgradeSpots[0].level = Math.min(10, Math.max(1, savedUpgrades.speed));
        }
        this.toolsState.owned = { twin_fork: true, ...(savedTools?.owned || {}) };
        this.toolsState.equipped = this.toolsState.owned[savedTools?.equipped] ? savedTools.equipped : 'twin_fork';
        this.toolsState.levels = { twin_fork: 1, basic_vac: 1, '4way_suction': 1, ...(savedTools?.levels || {}) };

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
        if (this.galaxy) this.galaxy.rotation.y -= dt * 0.015;
        this.beacons.forEach((b, i) => b.scale.setScalar(0.9 + Math.sin(this.elapsed * 3 + i) * 0.15));

        const maxC = this.platformHalfSize - 1.8;
        playerState.pos.x = Math.max(-maxC, Math.min(maxC, playerState.pos.x));
        playerState.pos.z = Math.max(-maxC, Math.min(maxC, playerState.pos.z));
        playerState.pos.y = 0.08;
        this.vehicle.group.position.copy(playerState.pos);
        this.vehicle.group.rotation.y = playerState.rotation;

        for (const p of this.portals) {
            p.planet.rotation.y += dt * 0.8;
            const d = Math.hypot(playerState.pos.x - p.x, playerState.pos.z - p.z);
            if (p.id === 'mars' && !this.marsUnlocked) {
                if (d < p.radius && playerState.money >= this.marsUnlockCost) {
                    const req = this.getHoldDuration(0);
                    this.marsHoldTimer += dt;
                    this.setPortalProgressArc(p, this.marsHoldTimer / req);
                    if (this.marsHoldTimer >= req) {
                        this.marsHoldTimer = 0;
                        this.setPortalProgressArc(p, 0);
                        this.marsUnlocked = true;
                        playerState.money -= this.marsUnlockCost;
                        playPopSound(880, 0.07);
                        this.spawnFlyingCash(new THREE.Vector3(playerState.pos.x, 1.2, playerState.pos.z), new THREE.Vector3(p.x, 1.5, p.z), 6);
                        this.onUnlockMars?.();
                        this.refreshAllLabels(playerState.money);
                    }
                } else if (this.marsHoldTimer > 0 || p.progressArc?.visible) {
                    this.marsHoldTimer = 0;
                    this.setPortalProgressArc(p, 0);
                }
                continue;
            }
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
                item.mesh.geometry.dispose();
                item.mesh.material.dispose();
                this.flyingCash.splice(i, 1);
            }
        }
    }
}