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
        this.thrusters = [];
        this.holoRings = [];
        this.elapsed = 0;
        this.marsUnlocked = false;
        this.saturnUnlocked = false;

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
            [0x38bdf8, 2.4, 52, -24, 7, 0],
            [0xffffff, 2.8, 42, 24, 5.2, 0],
            [0x34d399, 2.0, 48, -28, 7, -18],
            [0x93c5fd, 1.6, 44, 0, 10, 4],
            [0x0ea5e9, 2.6, 42, 0, 4, 28]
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
                    const d = Math.random() * 48;
                    const a = (i % 3) * ((Math.PI * 2) / 3) + d * 0.14 + (Math.random() - 0.5) * 0.5;
                    pos.set([Math.cos(a) * d - 78, -16 + (Math.random() - 0.5) * 3, Math.sin(a) * d - 88], i * 3);
                    const m = d / 48;
                    col.set([0.4 + m * 0.5, 0.2 + (1 - m) * 0.6, 0.95], i * 3);
                } else {
                    let x, z;
                    do {
                        x = (Math.random() - 0.5) * spread;
                        z = (Math.random() - 0.5) * spread;
                    } while (Math.abs(x) < this.platformHalfWidth + 14 && Math.abs(z) < this.platformHalfDepth + 14);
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

        this.stars = makeStars(3200, 380, 120, 0.72);
        this.galaxy = makeStars(2000, 0, 0, 0.78, 0.88, true);

        const sizeX = this.platformHalfWidth * 2;
        const sizeZ = this.platformHalfDepth * 2;
        const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.65 });
        const deckMat = new THREE.MeshStandardMaterial({ color: 0x293952, roughness: 0.45, metalness: 0.48 });
        const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 });
        const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.25 });
        const neonCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        const glassMat = new THREE.MeshPhysicalMaterial({
            color: 0x7dd3fc,
            emissive: 0x0c4a6e,
            emissiveIntensity: 0.22,
            transparent: true,
            opacity: 0.14,
            roughness: 0.08,
            metalness: 0.1,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        const roofGlassMat = new THREE.MeshPhysicalMaterial({
            color: 0x7dd3fc,
            emissive: 0x0c4a6e,
            emissiveIntensity: 0.12,
            transparent: true,
            opacity: 0.07,
            roughness: 0.05,
            metalness: 0.05,
            side: THREE.DoubleSide,
            depthWrite: false
        });

        const hull = new THREE.Mesh(new THREE.BoxGeometry(sizeX, 1.3, sizeZ), hullMat);
        hull.position.y = -0.65;
        this.scene.add(hull);

        const deck = new THREE.Mesh(new THREE.BoxGeometry(sizeX - 4.4, 0.08, sizeZ - 4.4), deckMat);
        deck.position.y = 0.04;
        this.scene.add(deck);

        const spawnMat = new THREE.MeshBasicMaterial({
            color: 0xe2e8f0,
            transparent: true,
            opacity: 0.55,
            side: THREE.DoubleSide
        });
        const spawnDisc = new THREE.Mesh(new THREE.CircleGeometry(2.3, 48), spawnMat);
        spawnDisc.rotation.x = -Math.PI / 2;
        spawnDisc.position.set(0, 0.09, 7);
        this.scene.add(spawnDisc);

        const spawnOuterRing = new THREE.Mesh(new THREE.RingGeometry(3.05, 3.28, 48), spawnMat);
        spawnOuterRing.rotation.x = -Math.PI / 2;
        spawnOuterRing.position.set(0, 0.09, 7);
        this.scene.add(spawnOuterRing);

        const t = 0.75, h = 0.65;
        const pX = this.platformHalfWidth - t / 2;
        const pZ = this.platformHalfDepth - t / 2;
        for (const [w, d, x, z] of [
            [sizeX, t, 0, -pZ],
            [sizeX, t, 0, pZ],
            [t, sizeZ, -pX, 0],
            [t, sizeZ, pX, 0]
        ]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMat);
            rail.position.set(x, h / 2, z);
            this.scene.add(rail);
            const neon = new THREE.Mesh(new THREE.BoxGeometry(w > d ? w - 1.2 : 0.16, 0.09, d > w ? d - 1.2 : 0.16), neonCyan);
            neon.position.set(x, h + 0.04, z);
            this.scene.add(neon);
        }

        const glassH = 9.5;
        const tilt = 0.22;
        const topOffset = Math.sin(tilt) * glassH;
        const wallH = Math.cos(tilt) * glassH;
        const colHalf = 1.4;
        const spanX = (pX - colHalf) * 2;
        const spanZ = (pZ - colHalf) * 2;

        const addGlassWall = (w, x, z, rotY, ribsCount) => {
            const wallGroup = new THREE.Group();
            wallGroup.position.set(x, 0.65, z);
            wallGroup.rotation.y = rotY;

            const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, glassH), glassMat);
            pane.position.set(0, wallH / 2, topOffset / 2);
            pane.rotation.x = tilt;
            wallGroup.add(pane);

            const topBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.48, 0.6), darkTrimMat);
            topBeam.position.set(0, wallH, topOffset);
            wallGroup.add(topBeam);

            const topNeon = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.09, 0.64), neonCyan);
            topNeon.position.set(0, wallH - 0.23, topOffset);
            wallGroup.add(topNeon);

            for (let r = 1; r < ribsCount; r++) {
                const rx = -w / 2 + (w / ribsCount) * r;
                const rib = new THREE.Mesh(new THREE.BoxGeometry(0.32, glassH, 0.4), frameMat);
                rib.position.set(rx, wallH / 2, topOffset / 2);
                rib.rotation.x = tilt;
                wallGroup.add(rib);
            }

            for (const ratio of [0.35, 0.72]) {
                const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.22), frameMat);
                bar.position.set(0, wallH * ratio, topOffset * ratio);
                wallGroup.add(bar);
            }

            this.scene.add(wallGroup);
        };

        addGlassWall(spanX, 0, -pZ, 0, 8);
        addGlassWall(spanX, 0, pZ, Math.PI, 8);
        addGlassWall(spanZ, -pX, 0, Math.PI / 2, 6);
        addGlassWall(spanZ, pX, 0, -Math.PI / 2, 6);

        const colSize = 2.8;
        const colTotalH = 0.65 + wallH + 0.35;
        const colOffsetX = this.platformHalfWidth - colSize / 2 + 0.15;
        const colOffsetZ = this.platformHalfDepth - colSize / 2 + 0.15;

        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            const cx = sx * colOffsetX;
            const cz = sz * colOffsetZ;

            const shaft = new THREE.Mesh(new THREE.BoxGeometry(colSize, colTotalH, colSize), darkTrimMat);
            shaft.position.set(cx, colTotalH / 2, cz);
            this.scene.add(shaft);

            const plinth = new THREE.Mesh(new THREE.BoxGeometry(colSize + 0.55, 1.3, colSize + 0.55), frameMat);
            plinth.position.set(cx, 0.65, cz);
            this.scene.add(plinth);

            const capital = new THREE.Mesh(new THREE.BoxGeometry(colSize + 0.65, 0.85, colSize + 0.65), frameMat);
            capital.position.set(cx, colTotalH - 0.3, cz);
            this.scene.add(capital);

            const neonVert = new THREE.Mesh(new THREE.BoxGeometry(0.28, colTotalH - 1.8, 0.28), neonCyan);
            neonVert.position.set(cx - sx * (colSize / 2 - 0.05), colTotalH / 2, cz - sz * (colSize / 2 - 0.05));
            this.scene.add(neonVert);
        }

        const roofY = 0.65 + wallH;
        const rimW = 3.2;
        const outerEdgeX = pX - topOffset;
        const outerEdgeZ = pZ - topOffset;
        const innerEdgeX = outerEdgeX - rimW;
        const innerEdgeZ = outerEdgeZ - rimW;
        const frameSpanX = innerEdgeX * 2 + 0.25;
        const frameSpanZ = innerEdgeZ * 2 + 0.25;

        for (const [gw, gd, gx, gz, fx, fz, fw, fd] of [
            [spanX, rimW, 0, -(outerEdgeZ - rimW / 2), 0, -innerEdgeZ, frameSpanX, 0.28],
            [spanX, rimW, 0, (outerEdgeZ - rimW / 2), 0, innerEdgeZ, frameSpanX, 0.28],
            [rimW, spanZ, -(outerEdgeX - rimW / 2), 0, -innerEdgeX, 0, 0.28, frameSpanZ],
            [rimW, spanZ, (outerEdgeX - rimW / 2), 0, innerEdgeX, 0, 0.28, frameSpanZ]
        ]) {
            const roofGlass = new THREE.Mesh(new THREE.PlaneGeometry(gw, gd), roofGlassMat);
            roofGlass.rotation.x = Math.PI / 2;
            roofGlass.position.set(gx, roofY, gz);
            this.scene.add(roofGlass);

            const innerFrame = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.26, fd), frameMat);
            innerFrame.position.set(fx, roofY, fz);
            this.scene.add(innerFrame);
        }

        for (const tx of [-24, -12, 0, 12, 24]) {
            const housing = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.0, 2.2, 20), darkTrimMat);
            housing.rotation.x = Math.PI / 2;
            housing.position.set(tx, -0.2, this.platformHalfDepth + 1.0);
            this.scene.add(housing);

            const core = new THREE.Mesh(new THREE.CircleGeometry(1.35, 24), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
            core.position.set(tx, -0.2, this.platformHalfDepth + 2.12);
            this.scene.add(core);
            this.thrusters.push(core);
        }

        const createScreenTexture = (accentHex, title) => {
            const c = document.createElement('canvas');
            c.width = 256;
            c.height = 160;
            const ctx = c.getContext('2d');
            ctx.fillStyle = '#06101f';
            ctx.fillRect(0, 0, 256, 160);
            ctx.strokeStyle = accentHex;
            ctx.lineWidth = 4;
            ctx.strokeRect(6, 6, 244, 148);
            ctx.fillStyle = accentHex;
            ctx.fillRect(18, 18, 95, 14);
            ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
            ctx.fillRect(18, 44, 130, 52);
            ctx.fillRect(160, 44, 78, 96);
            for (let b = 0; b < 5; b++) {
                ctx.fillStyle = accentHex;
                ctx.fillRect(26 + b * 24, 88 - (b % 3 + 1) * 12, 14, (b % 3 + 1) * 12);
            }
            ctx.fillStyle = '#e0f2fe';
            ctx.font = 'bold 13px monospace';
            ctx.fillText(title, 20, 122);
            return new THREE.CanvasTexture(c);
        };

        const screenTexLeft = createScreenTexture('#38bdf8', 'NAV // SECTOR 01');
        const screenTexRight = createScreenTexture('#34d399', 'SYS // TELEMETRY');

        for (const [cx, cz, rot] of [[-12, -10.5, 0.22], [12, -10.5, -0.22]]) {
            const pcStation = new THREE.Group();
            pcStation.position.set(cx, 0.08, cz);
            pcStation.rotation.y = rot;
            pcStation.scale.setScalar(1.38);

            const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.45), frameMat);
            deskTop.position.set(0, 1.05, 0);
            pcStation.add(deskTop);

            const deskTrim = new THREE.Mesh(new THREE.BoxGeometry(3.44, 0.05, 1.49), neonCyan);
            deskTrim.position.set(0, 1.05, 0);
            pcStation.add(deskTrim);

            for (const lx of [-1.45, 1.45]) {
                const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, 1.25), darkTrimMat);
                leg.position.set(lx, 0.525, 0);
                pcStation.add(leg);
            }

            const tower = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.92, 0.95), darkTrimMat);
            tower.position.set(1.32, 1.58, -0.08);
            pcStation.add(tower);

            const towerLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), neonCyan);
            towerLed.position.set(1.12, 1.58, 0.39);
            pcStation.add(towerLed);

            const matPad = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.02, 0.52), darkTrimMat);
            matPad.position.set(-0.2, 1.13, 0.34);
            pcStation.add(matPad);

            const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.04, 0.32), frameMat);
            keyboard.position.set(-0.35, 1.15, 0.34);
            pcStation.add(keyboard);

            const keyGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.24), neonCyan);
            keyGlow.rotation.x = -Math.PI / 2;
            keyGlow.position.set(-0.35, 1.175, 0.34);
            pcStation.add(keyGlow);

            const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.24), frameMat);
            mouse.position.set(0.35, 1.15, 0.34);
            pcStation.add(mouse);

            const addMonitor = (mx, mz, mRotY, tex) => {
                const monGroup = new THREE.Group();
                monGroup.position.set(mx, 1.12, mz);
                monGroup.rotation.y = mRotY;

                const foot = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.36), darkTrimMat);
                foot.position.y = 0.025;
                monGroup.add(foot);

                const neck = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.12), darkTrimMat);
                neck.position.set(0, 0.26, -0.06);
                monGroup.add(neck);

                const bezel = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.78, 0.08), darkTrimMat);
                bezel.position.set(0, 0.68, 0.02);
                monGroup.add(bezel);

                const display = new THREE.Mesh(
                    new THREE.PlaneGeometry(1.22, 0.68),
                    new THREE.MeshBasicMaterial({ map: tex })
                );
                display.position.set(0, 0.68, 0.065);
                monGroup.add(display);
                this.holoRings.push(display);

                pcStation.add(monGroup);
            };

            addMonitor(-0.78, -0.26, 0.22, screenTexLeft);
            addMonitor(0.45, -0.28, -0.18, screenTexRight);

            this.scene.add(pcStation);
        }
    }

    setupNorthPortals() {
        const startX = -32.4;
        const spacing = 7.2;
        const zPos = -20;

        const worlds = [
            { id: 'earth', name: 'WORLD 1: EARTH', color: 0x2ecc71, emissive: 0x2980b9, locked: false, comingSoon: false },
            { id: 'mars', name: 'WORLD 2: MARS', color: 0xe67e22, emissive: 0xc0392b, locked: true, comingSoon: false },
            { id: 'saturn', name: 'WORLD 3: SATURN', color: 0xfacc15, emissive: 0xd97706, locked: true, comingSoon: false, hasRing: true },
            ...Array.from({ length: 7 }, (_, idx) => ({
                id: `coming_soon_${idx + 4}`,
                name: `WORLD ${idx + 4}`,
                color: 0x64748b,
                emissive: 0x334155,
                locked: true,
                comingSoon: true
            }))
        ];

        worlds.forEach((cfg, index) => {
            const x = startX + index * spacing;
            const group = new THREE.Group();
            group.position.set(x, 0.08, zPos);

            if (cfg.comingSoon) {
                const pad = new THREE.Mesh(
                    new THREE.RingGeometry(2.25, 2.75, 40),
                    new THREE.MeshBasicMaterial({ color: 0x64748b, side: THREE.DoubleSide })
                );
                pad.rotation.x = -Math.PI / 2;
                pad.position.y = 0.03;
                group.add(pad);

                const innerDisc = new THREE.Mesh(
                    new THREE.CircleGeometry(2.22, 40),
                    new THREE.MeshBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
                );
                innerDisc.rotation.x = -Math.PI / 2;
                innerDisc.position.y = 0.02;
                group.add(innerDisc);

                const label = makeLabelSprite('COMING SOON', '#94a3b8', 512, 110);
                label.position.set(0, 1.35, 0);
                label.scale.set(5.4, 1.2, 1);
                drawCardLabel(label, `WORLD ${index + 1}`, 'COMING SOON', 'rgba(148,163,184,0.28)', '#94a3b8', 24, 24);
                group.add(label);

                this.scene.add(group);
                return;
            }

            const pad = new THREE.Mesh(
                new THREE.RingGeometry(2.3, 2.8, 40),
                new THREE.MeshBasicMaterial({ color: cfg.locked ? 0xf97316 : cfg.color, side: THREE.DoubleSide })
            );
            pad.rotation.x = -Math.PI / 2;
            pad.position.y = 0.03;
            group.add(pad);

            const progressArc = new THREE.Mesh(
                new THREE.RingGeometry(2.3, 2.6, 40, 1, 0, 0.01),
                new THREE.MeshBasicMaterial({ color: 0x2ecc71, side: THREE.DoubleSide })
            );
            progressArc.rotation.x = -Math.PI / 2;
            progressArc.position.y = 0.05;
            progressArc.visible = false;
            group.add(progressArc);

            const planet = new THREE.Mesh(
                new THREE.IcosahedronGeometry(cfg.hasRing ? 1.15 : 1.4, 2),
                new THREE.MeshStandardMaterial({
                    color: cfg.locked ? 0x9a3412 : cfg.color,
                    emissive: cfg.locked ? 0x7c2d12 : cfg.emissive,
                    emissiveIntensity: 0.35,
                    roughness: 0.4
                })
            );
            planet.position.y = 2.45;
            group.add(planet);

            let saturnRing = null;
            if (cfg.hasRing) {
                saturnRing = new THREE.Mesh(
                    new THREE.RingGeometry(1.45, 2.15, 36),
                    new THREE.MeshBasicMaterial({
                        color: 0xfde047,
                        side: THREE.DoubleSide,
                        transparent: true,
                        opacity: 0.85
                    })
                );
                saturnRing.rotation.x = Math.PI * 0.38;
                saturnRing.rotation.y = 0.25;
                planet.add(saturnRing);
            }

            const label = makeLabelSprite(cfg.name, '#ffffff', 512, 110);
            label.position.set(0, 4.6, 0);
            label.scale.set(6.0, 1.35, 1);
            group.add(label);

            this.scene.add(group);
            this.portals.push({ ...cfg, x, z: zPos, pad, progressArc, planet, saturnRing, label, radius: 2.75 });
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
                drawCardLabel(p.label, 'WORLD 1: EARTH', 'ENTER', '#34d399', '#34d399', 26, 24);
            } else if (p.id === 'mars') {
                p.locked = !this.marsUnlocked;
                p.pad.material.color.setHex(this.marsUnlocked ? p.color : 0xf97316);
                p.planet.material.color.setHex(this.marsUnlocked ? p.color : 0x9a3412);
                p.planet.material.emissive.setHex(this.marsUnlocked ? p.emissive : 0x7c2d12);
                p.planet.material.emissiveIntensity = this.marsUnlocked ? 0.45 : 0.2;
                drawCardLabel(
                    p.label,
                    'WORLD 2: MARS',
                    this.marsUnlocked ? 'ENTER' : 'CLEAR EARTH',
                    this.marsUnlocked ? '#fb923c' : '#94a3b8',
                    this.marsUnlocked ? '#fb923c' : '#f87171',
                    26,
                    24
                );
            } else if (p.id === 'saturn') {
                p.locked = !this.saturnUnlocked;
                p.pad.material.color.setHex(this.saturnUnlocked ? p.color : 0x92400e);
                p.planet.material.color.setHex(this.saturnUnlocked ? p.color : 0x78350f);
                p.planet.material.emissive.setHex(this.saturnUnlocked ? p.emissive : 0x451a03);
                p.planet.material.emissiveIntensity = this.saturnUnlocked ? 0.48 : 0.2;
                if (p.saturnRing) {
                    p.saturnRing.material.color.setHex(this.saturnUnlocked ? 0xfde047 : 0x78350f);
                    p.saturnRing.material.opacity = this.saturnUnlocked ? 0.85 : 0.35;
                }
                drawCardLabel(
                    p.label,
                    'WORLD 3: SATURN',
                    this.saturnUnlocked ? 'ENTER' : 'CLEAR MARS',
                    this.saturnUnlocked ? '#facc15' : '#94a3b8',
                    this.saturnUnlocked ? '#facc15' : '#f87171',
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

    enter(playerState, savedUpgrades = null, marsUnlocked = false, savedTools = null, saturnUnlocked = false) {
        this.marsUnlocked = Boolean(marsUnlocked);
        this.saturnUnlocked = Boolean(saturnUnlocked);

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
        this.thrusters.forEach((t, i) => t.scale.setScalar(0.94 + Math.sin(this.elapsed * 14 + i) * 0.06));
        this.holoRings.forEach((h, i) => { h.material.color.setScalar(0.88 + Math.sin(this.elapsed * 4 + i) * 0.12); });

        const maxX = this.platformHalfWidth - 2.4;
        const maxZ = this.platformHalfDepth - 2.4;
        playerState.pos.x = Math.max(-maxX, Math.min(maxX, playerState.pos.x));
        playerState.pos.z = Math.max(-maxZ, Math.min(maxZ, playerState.pos.z));
        playerState.pos.y = 0.08;
        this.vehicle.group.position.copy(playerState.pos);
        this.vehicle.group.rotation.y = playerState.rotation;

        for (const p of this.portals) {
            p.planet.rotation.y += dt * 0.8;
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
                item.mesh.geometry.dispose();
                item.mesh.material.dispose();
                this.flyingCash.splice(i, 1);
            }
        }
    }
}