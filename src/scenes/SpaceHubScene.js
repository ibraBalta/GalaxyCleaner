import * as THREE from 'three';
import { playPopSound } from '../core/audio.js';

export const TOOLS_CONFIG = [
    {
        id: '4way_suction',
        title: '4-WAY SUCTION',
        cost: 10000,
        x: 18.5,
        z: -8.5,
        accent: 0xc084fc
    }
    // Pour ajouter un futur outil aligné à droite :
    // {
    //     id: 'magnet_beam',
    //     title: 'MAGNET BEAM',
    //     cost: 35000,
    //     x: 18.5,
    //     z: 0.5,
    //     accent: 0x38bdf8
    // }
];

export class SpaceHubScene {
    constructor(vehicle, onEnterLevel, onProgressChanged, onUnlockMars, onToolsChanged) {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x03050c);
        this.vehicle = vehicle;
        this.onEnterLevel = onEnterLevel;
        this.onProgressChanged = onProgressChanged;
        this.onUnlockMars = onUnlockMars;
        this.onToolsChanged = onToolsChanged;

        this.platformHalfSize = 27;
        this.portals = [];
        this.upgradeSpots = [];
        this.toolSpots = [];
        this.flyingCash = [];
        this.beacons = [];
        this.stars = null;
        this.galaxy = null;
        this.elapsed = 0;
        this.marsUnlocked = false;
        this.marsUnlockCost = 10000;
        this.marsHoldTimer = 0;

        this.toolsState = {
            owned: {},
            equipped: null
        };

        this.setupLights();
        this.setupUniverseAround();
        this.setupSpaceshipDeck();
        this.setupNorthPortals();
        this.setupLeftUpgradeSpots();
        this.setupRightToolSpots();
    }

    setupLights() {
        this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));

        const mainLight = new THREE.DirectionalLight(0xe0f2fe, 1.35);
        mainLight.position.set(20, 38, 22);
        this.scene.add(mainLight);

        const leftLight = new THREE.PointLight(0x38bdf8, 2.2, 42);
        leftLight.position.set(-16, 7, 0);
        this.scene.add(leftLight);

        const rightLight = new THREE.PointLight(0xc084fc, 2.2, 42);
        rightLight.position.set(16, 7, 0);
        this.scene.add(rightLight);

        const northLight = new THREE.PointLight(0x34d399, 1.8, 38);
        northLight.position.set(0, 7, -16);
        this.scene.add(northLight);

        const centerLight = new THREE.PointLight(0x93c5fd, 1.4, 35);
        centerLight.position.set(0, 9, 4);
        this.scene.add(centerLight);
    }

    setupUniverseAround() {
        const starCount = 2600;
        const starGeo = new THREE.BufferGeometry();
        const positions = new Float32Array(starCount * 3);
        const colors = new Float32Array(starCount * 3);

        for (let i = 0; i < starCount; i++) {
            let x, z;
            do {
                x = (Math.random() - 0.5) * 320;
                z = (Math.random() - 0.5) * 320;
            } while (Math.abs(x) < this.platformHalfSize + 14 && Math.abs(z) < this.platformHalfSize + 14);

            positions[i * 3] = x;
            positions[i * 3 + 1] = (Math.random() - 0.35) * 110;
            positions[i * 3 + 2] = z;

            const tint = Math.random();
            colors[i * 3] = tint > 0.7 ? 0.75 : 1.0;
            colors[i * 3 + 1] = tint > 0.3 ? 0.88 : 0.96;
            colors[i * 3 + 2] = 1.0;
        }

        starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        this.stars = new THREE.Points(
            starGeo,
            new THREE.PointsMaterial({ size: 0.7, vertexColors: true })
        );
        this.scene.add(this.stars);

        const galCount = 1800;
        const galGeo = new THREE.BufferGeometry();
        const galPos = new Float32Array(galCount * 3);
        const galCol = new Float32Array(galCount * 3);

        for (let i = 0; i < galCount; i++) {
            const dist = Math.random() * 42;
            const branch = (i % 3) * ((Math.PI * 2) / 3);
            const a = branch + dist * 0.14 + (Math.random() - 0.5) * 0.5;
            galPos[i * 3] = Math.cos(a) * dist - 65;
            galPos[i * 3 + 1] = -18 + (Math.random() - 0.5) * 3;
            galPos[i * 3 + 2] = Math.sin(a) * dist - 78;

            const mix = dist / 42;
            galCol[i * 3] = 0.4 + mix * 0.5;
            galCol[i * 3 + 1] = 0.2 + (1 - mix) * 0.6;
            galCol[i * 3 + 2] = 0.95;
        }

        galGeo.setAttribute('position', new THREE.BufferAttribute(galPos, 3));
        galGeo.setAttribute('color', new THREE.BufferAttribute(galCol, 3));
        this.galaxy = new THREE.Points(
            galGeo,
            new THREE.PointsMaterial({ size: 0.75, vertexColors: true, transparent: true, opacity: 0.85 })
        );
        this.scene.add(this.galaxy);
    }

    setupSpaceshipDeck() {
        const size = this.platformHalfSize * 2;

        const hull = new THREE.Mesh(
            new THREE.BoxGeometry(size, 1.1, size),
            new THREE.MeshStandardMaterial({ color: 0x162033, roughness: 0.38, metalness: 0.65 })
        );
        hull.position.y = -0.55;
        this.scene.add(hull);

        const innerDeck = new THREE.Mesh(
            new THREE.BoxGeometry(size - 5, 0.08, size - 5),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.5 })
        );
        innerDeck.position.y = 0.04;
        this.scene.add(innerDeck);

        const spawnPad = new THREE.Mesh(
            new THREE.RingGeometry(2.6, 2.95, 48),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
        );
        spawnPad.rotation.x = -Math.PI / 2;
        spawnPad.position.set(0, 0.09, 7);
        this.scene.add(spawnPad);

        const railMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 });
        const neonMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        const t = 0.65;
        const h = 0.45;
        const edges = [
            { w: size, d: t, x: 0, z: -this.platformHalfSize + t / 2 },
            { w: size, d: t, x: 0, z: this.platformHalfSize - t / 2 },
            { w: t, d: size, x: -this.platformHalfSize + t / 2, z: 0 },
            { w: t, d: size, x: this.platformHalfSize - t / 2, z: 0 }
        ];
        for (const e of edges) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(e.w, h, e.d), railMat);
            rail.position.set(e.x, h / 2, e.z);
            this.scene.add(rail);

            const neon = new THREE.Mesh(
                new THREE.BoxGeometry(e.w > e.d ? e.w - 1.2 : 0.16, 0.08, e.d > e.w ? e.d - 1.2 : 0.16),
                neonMat
            );
            neon.position.set(e.x, h + 0.04, e.z);
            this.scene.add(neon);
        }

        const c = this.platformHalfSize - 1.4;
        const corners = [
            [-c, -c],
            [c, -c],
            [-c, c],
            [c, c]
        ];
        for (const [cx, cz] of corners) {
            const pillar = new THREE.Mesh(
                new THREE.CylinderGeometry(0.45, 0.65, 2.4, 12),
                railMat
            );
            pillar.position.set(cx, 1.2, cz);
            this.scene.add(pillar);

            const orb = new THREE.Mesh(
                new THREE.SphereGeometry(0.42, 16, 16),
                new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
            );
            orb.position.set(cx, 2.65, cz);
            this.scene.add(orb);
            this.beacons.push(orb);
        }
    }

    makeLabelSprite(text, color = '#ffffff', width = 512, height = 128) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = color;
        ctx.font = 'bold 36px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, width / 2, height / 2);

        const tex = new THREE.CanvasTexture(canvas);
        return new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    }

    isSpotMaxed(spot) {
        return spot.maxLevel && spot.level >= spot.maxLevel;
    }

    updateSpotLabel(spot, playerMoney) {
        const isMax = this.isSpotMaxed(spot);
        const cost = isMax ? 0 : spot.getCost(spot.level);
        const canAfford = !isMax && playerMoney >= cost;
        const canvas = spot.labelSprite.material.map.image;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = 'rgba(10, 15, 30, 0.88)';
        ctx.beginPath();
        ctx.roundRect(24, 8, canvas.width - 48, canvas.height - 16, 20);
        ctx.fill();

        ctx.strokeStyle = isMax ? '#facc15' : canAfford ? '#38bdf8' : 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 4;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 32px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${spot.title} • LVL ${spot.level}`, canvas.width / 2, 46);

        if (isMax) {
            ctx.fillStyle = '#facc15';
            ctx.font = 'bold 34px Segoe UI, sans-serif';
            ctx.fillText('MAX', canvas.width / 2, 92);
        } else {
            ctx.fillStyle = canAfford ? '#2ecc71' : '#f87171';
            ctx.font = 'bold 34px Segoe UI, sans-serif';
            ctx.fillText(`$${cost}`, canvas.width / 2, 92);
        }

        spot.labelSprite.material.map.needsUpdate = true;
    }

    updateToolSpotLabel(spot, playerMoney) {
        const owned = Boolean(this.toolsState.owned[spot.id]);
        const equipped = this.toolsState.equipped === spot.id;
        const canAfford = !owned && playerMoney >= spot.cost;

        const canvas = spot.labelSprite.material.map.image;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = 'rgba(10, 15, 30, 0.88)';
        ctx.beginPath();
        ctx.roundRect(24, 8, canvas.width - 48, canvas.height - 16, 20);
        ctx.fill();

        ctx.strokeStyle = equipped ? '#2ecc71' : owned ? '#facc15' : canAfford ? '#c084fc' : 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 4;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 30px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(spot.title, canvas.width / 2, 46);

        if (equipped) {
            ctx.fillStyle = '#2ecc71';
            ctx.font = 'bold 32px Segoe UI, sans-serif';
            ctx.fillText('EQUIPPED', canvas.width / 2, 92);
        } else if (owned) {
            ctx.fillStyle = '#facc15';
            ctx.font = 'bold 30px Segoe UI, sans-serif';
            ctx.fillText('STEP TO EQUIP', canvas.width / 2, 92);
        } else {
            ctx.fillStyle = canAfford ? '#2ecc71' : '#f87171';
            ctx.font = 'bold 32px Segoe UI, sans-serif';
            ctx.fillText(`$${spot.cost.toLocaleString()}`, canvas.width / 2, 92);
        }

        spot.labelSprite.material.map.needsUpdate = true;
    }

    refreshAllLabels(playerMoney) {
        for (const s of this.upgradeSpots) {
            this.updateSpotLabel(s, playerMoney);
        }
        for (const t of this.toolSpots) {
            this.updateToolSpotLabel(t, playerMoney);
        }
        for (const portal of this.portals) {
            this.updatePortalVisuals(portal, playerMoney);
        }
    }

    drawPortalCard(portal, titleText, subText, borderColor, subColor) {
        const canvas = portal.label.material.map.image;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = 'rgba(10, 15, 30, 0.88)';
        ctx.beginPath();
        ctx.roundRect(18, 6, canvas.width - 36, canvas.height - 12, 18);
        ctx.fill();

        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 28px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(titleText, canvas.width / 2, 42);

        ctx.fillStyle = subColor;
        ctx.font = 'bold 24px Segoe UI, sans-serif';
        ctx.fillText(subText, canvas.width / 2, 80);

        portal.label.material.map.needsUpdate = true;
    }

    updatePortalVisuals(portal, playerMoney) {
        if (portal.id === 'earth') {
            this.drawPortalCard(portal, 'WORLD 1: EARTH', 'ENTER', '#34d399', '#34d399');
            return;
        }

        if (portal.id === 'mars') {
            const unlocked = this.marsUnlocked;
            portal.locked = !unlocked;

            portal.pad.material.color.setHex(unlocked ? portal.color : 0xf97316);
            portal.planet.material.color.setHex(unlocked ? portal.color : 0x9a3412);
            portal.planet.material.emissive.setHex(unlocked ? portal.emissive : 0x7c2d12);
            portal.planet.material.emissiveIntensity = unlocked ? 0.45 : 0.2;

            if (unlocked) {
                this.drawPortalCard(portal, 'WORLD 2: MARS', 'ENTER', '#fb923c', '#fb923c');
            } else {
                const canAfford = playerMoney >= this.marsUnlockCost;
                this.drawPortalCard(
                    portal,
                    'WORLD 2: MARS',
                    `UNLOCK $${this.marsUnlockCost.toLocaleString()}`,
                    canAfford ? '#2ecc71' : '#94a3b8',
                    canAfford ? '#2ecc71' : '#f87171'
                );
            }
        }
    }

    setPortalProgressArc(portal, pct) {
        if (!portal.progressArc) return;
        if (pct <= 0.001) {
            portal.progressArc.visible = false;
            return;
        }
        portal.progressArc.visible = true;
        portal.progressArc.geometry.dispose();
        portal.progressArc.geometry = new THREE.RingGeometry(
            portal.radius - 0.45,
            portal.radius - 0.14,
            40,
            1,
            0,
            Math.min(Math.PI * 2, pct * Math.PI * 2)
        );
    }

    setupNorthPortals() {
        const worlds = [
            { id: 'earth', name: 'WORLD 1: EARTH', x: -6.5, z: -18, color: 0x2ecc71, emissive: 0x2980b9, locked: false },
            { id: 'mars', name: 'WORLD 2: MARS', x: 6.5, z: -18, color: 0xe67e22, emissive: 0xc0392b, locked: true }
        ];

        worlds.forEach((cfg) => {
            const group = new THREE.Group();
            group.position.set(cfg.x, 0.08, cfg.z);

            const pad = new THREE.Mesh(
                new THREE.RingGeometry(2.5, 3.05, 40),
                new THREE.MeshBasicMaterial({
                    color: cfg.locked ? 0xf97316 : cfg.color,
                    side: THREE.DoubleSide
                })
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

            const label = this.makeLabelSprite(cfg.name, '#ffffff', 512, 110);
            label.position.set(0, 4.8, 0);
            label.scale.set(6.8, 1.5, 1);
            group.add(label);

            this.scene.add(group);
            this.portals.push({ ...cfg, pad, progressArc, planet, label, radius: 2.95 });
        });
    }

    createUpgradeProp(type) {
        const propGroup = new THREE.Group();

        if (type === 'speed') {
            const boltShape = new THREE.Shape();
            boltShape.moveTo(0.15, 1.15);
            boltShape.lineTo(-0.5, 0.05);
            boltShape.lineTo(-0.05, 0.05);
            boltShape.lineTo(-0.22, -1.05);
            boltShape.lineTo(0.5, 0.1);
            boltShape.lineTo(0.05, 0.1);
            boltShape.closePath();

            const boltGeo = new THREE.ExtrudeGeometry(boltShape, {
                depth: 0.22,
                bevelEnabled: true,
                bevelThickness: 0.05,
                bevelSize: 0.04,
                bevelSegments: 2
            });
            boltGeo.center();

            const bolt = new THREE.Mesh(
                boltGeo,
                new THREE.MeshStandardMaterial({
                    color: 0xfacc15,
                    emissive: 0xf59e0b,
                    emissiveIntensity: 0.65,
                    metalness: 0.4,
                    roughness: 0.2
                })
            );
            bolt.position.set(0, 1.9, 0);
            propGroup.add(bolt);

            const halo = new THREE.Mesh(
                new THREE.TorusGeometry(1.05, 0.06, 10, 32),
                new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
            );
            halo.rotation.x = Math.PI / 2;
            halo.position.set(0, 0.95, 0);
            propGroup.add(halo);
        } else if (type === 'suction') {
            const outerRing = new THREE.Mesh(
                new THREE.TorusGeometry(0.95, 0.11, 12, 32),
                new THREE.MeshStandardMaterial({
                    color: 0xa855f7,
                    emissive: 0x7e22ce,
                    emissiveIntensity: 0.6,
                    metalness: 0.7,
                    roughness: 0.2
                })
            );
            outerRing.rotation.x = Math.PI / 2.4;
            outerRing.position.set(0, 1.9, 0);
            propGroup.add(outerRing);

            const innerRing = new THREE.Mesh(
                new THREE.TorusGeometry(0.62, 0.08, 12, 28),
                new THREE.MeshStandardMaterial({
                    color: 0x38bdf8,
                    emissive: 0x0284c7,
                    emissiveIntensity: 0.65
                })
            );
            innerRing.rotation.x = -Math.PI / 2.4;
            innerRing.position.set(0, 1.9, 0);
            propGroup.add(innerRing);

            const core = new THREE.Mesh(
                new THREE.OctahedronGeometry(0.34, 0),
                new THREE.MeshBasicMaterial({ color: 0xf0abfc })
            );
            core.position.set(0, 1.9, 0);
            propGroup.add(core);
        } else if (type === 'capacity') {
            const frame = new THREE.Mesh(
                new THREE.BoxGeometry(1.25, 1.35, 1.25),
                new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.25 })
            );
            frame.position.set(0, 1.8, 0);
            propGroup.add(frame);

            const goldCore = new THREE.Mesh(
                new THREE.BoxGeometry(1.32, 0.8, 1.05),
                new THREE.MeshStandardMaterial({
                    color: 0xf59e0b,
                    emissive: 0xd97706,
                    emissiveIntensity: 0.45,
                    metalness: 0.75,
                    roughness: 0.2
                })
            );
            goldCore.position.set(0, 1.8, 0);
            propGroup.add(goldCore);

            const topCap = new THREE.Mesh(
                new THREE.CylinderGeometry(0.4, 0.5, 0.22, 16),
                new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6 })
            );
            topCap.position.set(0, 2.58, 0);
            propGroup.add(topCap);
        }

        return propGroup;
    }

    createToolProp(toolId) {
        const propGroup = new THREE.Group();

        if (toolId === '4way_suction') {
            const hub = new THREE.Mesh(
                new THREE.CylinderGeometry(0.45, 0.55, 0.6, 16),
                new THREE.MeshStandardMaterial({
                    color: 0x1e293b,
                    metalness: 0.8,
                    roughness: 0.25
                })
            );
            hub.position.y = 1.9;
            propGroup.add(hub);

            const armMat = new THREE.MeshStandardMaterial({
                color: 0xc084fc,
                emissive: 0x7e22ce,
                emissiveIntensity: 0.55,
                metalness: 0.6,
                roughness: 0.2
            });

            const dirs = [
                [0, -0.75],
                [0, 0.75],
                [-0.75, 0],
                [0.75, 0]
            ];
            for (const [dx, dz] of dirs) {
                const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.65), armMat);
                arm.position.set(dx, 1.9, dz);
                if (dx !== 0) arm.rotation.y = Math.PI / 2;
                propGroup.add(arm);
            }

            const ring = new THREE.Mesh(
                new THREE.TorusGeometry(1.05, 0.06, 10, 32),
                new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
            );
            ring.rotation.x = Math.PI / 2;
            ring.position.y = 1.9;
            propGroup.add(ring);
        } else {
            const core = new THREE.Mesh(
                new THREE.OctahedronGeometry(0.65, 0),
                new THREE.MeshStandardMaterial({
                    color: 0x38bdf8,
                    emissive: 0x0284c7,
                    emissiveIntensity: 0.6
                })
            );
            core.position.y = 1.9;
            propGroup.add(core);
        }

        return propGroup;
    }

    setupLeftUpgradeSpots() {
        const configs = [
            {
                key: 'speed',
                title: 'SPEED',
                x: -18.5,
                z: -8.5,
                accent: 0xfacc15,
                maxLevel: 10,
                getCost: (lvl) => Math.round(50 * Math.pow(1.65, lvl - 1))
            },
            {
                key: 'suction',
                title: 'SUCTION POWER',
                x: -18.5,
                z: 0.5,
                accent: 0xa855f7,
                maxLevel: 10,
                getCost: (lvl) => Math.round(60 * Math.pow(1.7, lvl - 1))
            },
            {
                key: 'capacity',
                title: 'CAPACITY',
                x: -18.5,
                z: 9.5,
                accent: 0xf59e0b,
                maxLevel: 10,
                getCost: (lvl) => Math.round(55 * Math.pow(1.65, lvl - 1))
            }
        ];

        const spotRadius = 2.65;

        configs.forEach((cfg) => {
            const group = new THREE.Group();
            group.position.set(cfg.x, 0.08, cfg.z);

            const baseDisk = new THREE.Mesh(
                new THREE.CylinderGeometry(spotRadius, spotRadius + 0.22, 0.16, 40),
                new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.3 })
            );
            baseDisk.position.y = 0.08;
            group.add(baseDisk);

            const accentRim = new THREE.Mesh(
                new THREE.RingGeometry(spotRadius - 0.12, spotRadius + 0.04, 40),
                new THREE.MeshBasicMaterial({ color: cfg.accent, side: THREE.DoubleSide })
            );
            accentRim.rotation.x = -Math.PI / 2;
            accentRim.position.y = 0.17;
            group.add(accentRim);

            const progressArc = new THREE.Mesh(
                new THREE.RingGeometry(spotRadius - 0.45, spotRadius - 0.14, 40, 1, 0, 0.01),
                new THREE.MeshBasicMaterial({ color: 0x2ecc71, side: THREE.DoubleSide })
            );
            progressArc.rotation.x = -Math.PI / 2;
            progressArc.position.y = 0.18;
            progressArc.visible = false;
            group.add(progressArc);

            const prop = this.createUpgradeProp(cfg.key);
            prop.position.set(0, 0, 0);
            group.add(prop);

            const labelSprite = this.makeLabelSprite(`${cfg.title} • LVL 1\n$50`, '#ffffff', 512, 128);
            labelSprite.position.set(0, 3.85, 0);
            labelSprite.scale.set(6.5, 1.65, 1);
            group.add(labelSprite);

            this.scene.add(group);

            this.upgradeSpots.push({
                ...cfg,
                radius: spotRadius,
                level: 1,
                holdTimer: 0,
                streakCount: 0,
                progressArc,
                prop,
                labelSprite
            });
        });
    }

    setupRightToolSpots() {
        const spotRadius = 2.65;

        TOOLS_CONFIG.forEach((cfg) => {
            const group = new THREE.Group();
            group.position.set(cfg.x, 0.08, cfg.z);

            const baseDisk = new THREE.Mesh(
                new THREE.CylinderGeometry(spotRadius, spotRadius + 0.22, 0.16, 40),
                new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.3 })
            );
            baseDisk.position.y = 0.08;
            group.add(baseDisk);

            const accentRim = new THREE.Mesh(
                new THREE.RingGeometry(spotRadius - 0.12, spotRadius + 0.04, 40),
                new THREE.MeshBasicMaterial({ color: cfg.accent, side: THREE.DoubleSide })
            );
            accentRim.rotation.x = -Math.PI / 2;
            accentRim.position.y = 0.17;
            group.add(accentRim);

            const progressArc = new THREE.Mesh(
                new THREE.RingGeometry(spotRadius - 0.45, spotRadius - 0.14, 40, 1, 0, 0.01),
                new THREE.MeshBasicMaterial({ color: 0x2ecc71, side: THREE.DoubleSide })
            );
            progressArc.rotation.x = -Math.PI / 2;
            progressArc.position.y = 0.18;
            progressArc.visible = false;
            group.add(progressArc);

            const prop = this.createToolProp(cfg.id);
            prop.position.set(0, 0, 0);
            group.add(prop);

            const labelSprite = this.makeLabelSprite(`${cfg.title}\n$${cfg.cost}`, '#ffffff', 512, 128);
            labelSprite.position.set(0, 3.85, 0);
            labelSprite.scale.set(6.5, 1.65, 1);
            group.add(labelSprite);

            this.scene.add(group);

            this.toolSpots.push({
                ...cfg,
                radius: spotRadius,
                holdTimer: 0,
                wasInside: false,
                progressArc,
                prop,
                labelSprite
            });
        });
    }

    resetSpotProgress(spot) {
        spot.holdTimer = 0;
        if ('streakCount' in spot) spot.streakCount = 0;
        spot.progressArc.visible = false;
    }

    setSpotProgressArc(spot, pct) {
        if (pct <= 0.001) {
            spot.progressArc.visible = false;
            return;
        }
        spot.progressArc.visible = true;
        spot.progressArc.geometry.dispose();
        spot.progressArc.geometry = new THREE.RingGeometry(
            spot.radius - 0.45,
            spot.radius - 0.14,
            40,
            1,
            0,
            Math.min(Math.PI * 2, pct * Math.PI * 2)
        );
    }

    spawnFlyingCash(startPos, targetPos) {
        const billMesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.55, 0.06, 0.3),
            new THREE.MeshBasicMaterial({ color: 0x2ecc71 })
        );
        billMesh.position.copy(startPos);
        this.scene.add(billMesh);

        this.flyingCash.push({
            mesh: billMesh,
            start: startPos.clone(),
            target: targetPos.clone(),
            progress: 0
        });
    }

    applyUpgradeStats(playerState) {
        const speedSpot = this.upgradeSpots.find((s) => s.key === 'speed');
        const suctionSpot = this.upgradeSpots.find((s) => s.key === 'suction');
        const capacitySpot = this.upgradeSpots.find((s) => s.key === 'capacity');

        const speedT = (Math.min(10, Math.max(1, speedSpot?.level || 1)) - 1) / 9;
        const suctionT = (Math.min(10, Math.max(1, suctionSpot?.level || 1)) - 1) / 9;
        const capacityT = (Math.min(10, Math.max(1, capacitySpot?.level || 1)) - 1) / 9;

        playerState.speed = 18 * Math.pow(30 / 18, speedT);
        playerState.suctionRadius = 6 * Math.pow(12 / 6, suctionT);
        playerState.suctionForce = 55 * Math.pow(135 / 55, suctionT);
        playerState.maxCargo = Math.round(150 * Math.pow(1000 / 150, capacityT));
    }

    applyToolState(playerState) {
        playerState.equippedTool = this.toolsState.equipped;
        this.vehicle.setEquippedTool(this.toolsState.equipped);
    }

    enter(playerState, savedUpgrades = null, marsUnlocked = false, savedTools = null) {
        this.marsUnlocked = Boolean(marsUnlocked);
        this.marsHoldTimer = 0;

        if (savedUpgrades) {
            for (const spot of this.upgradeSpots) {
                if (savedUpgrades[spot.key]) {
                    spot.level = spot.maxLevel
                        ? Math.min(spot.maxLevel, savedUpgrades[spot.key])
                        : savedUpgrades[spot.key];
                }
            }
        }

        if (savedTools) {
            this.toolsState.owned = { ...(savedTools.owned || {}) };
            this.toolsState.equipped = savedTools.equipped || null;
        }

        this.applyUpgradeStats(playerState);
        this.applyToolState(playerState);

        playerState.pos.set(0, 0.08, 7);
        playerState.vel.set(0, 0, 0);
        playerState.rotation = 0;
        this.vehicle.setSuctionRadius(0);
        this.vehicle.group.position.copy(playerState.pos);
        this.scene.add(this.vehicle.group);

        for (const spot of this.upgradeSpots) {
            this.resetSpotProgress(spot);
        }
        for (const spot of this.toolSpots) {
            this.resetSpotProgress(spot);
            spot.wasInside = false;
        }
        for (const p of this.portals) {
            this.setPortalProgressArc(p, 0);
        }
        this.refreshAllLabels(playerState.money);
    }

    getUpgradesMap() {
        const map = {};
        for (const spot of this.upgradeSpots) {
            map[spot.key] = spot.level;
        }
        return map;
    }

    getToolsState() {
        return {
            owned: { ...this.toolsState.owned },
            equipped: this.toolsState.equipped
        };
    }

    getRequiredHoldDuration(streakCount) {
        if (streakCount === 0) return 1.2;
        if (streakCount === 1) return 0.45;
        if (streakCount < 5) return 0.25;
        return 0.12;
    }

    update(dt, playerState) {
        this.elapsed += dt;
        if (this.stars) this.stars.rotation.y += dt * 0.008;
        if (this.galaxy) this.galaxy.rotation.y -= dt * 0.015;

        for (let i = 0; i < this.beacons.length; i++) {
            this.beacons[i].scale.setScalar(0.9 + Math.sin(this.elapsed * 3 + i) * 0.15);
        }

        const maxCoord = this.platformHalfSize - 1.8;
        playerState.pos.x = Math.max(-maxCoord, Math.min(maxCoord, playerState.pos.x));
        playerState.pos.z = Math.max(-maxCoord, Math.min(maxCoord, playerState.pos.z));
        playerState.pos.y = 0.08;

        this.vehicle.group.position.copy(playerState.pos);
        this.vehicle.group.rotation.y = playerState.rotation;

        for (const p of this.portals) {
            p.planet.rotation.y += dt * 0.8;
            const d = Math.hypot(playerState.pos.x - p.x, playerState.pos.z - p.z);

            if (p.id === 'mars' && !this.marsUnlocked) {
                if (d < p.radius && playerState.money >= this.marsUnlockCost) {
                    const requiredTime = this.getRequiredHoldDuration(0);
                    this.marsHoldTimer += dt;
                    this.setPortalProgressArc(p, this.marsHoldTimer / requiredTime);

                    if (this.marsHoldTimer >= requiredTime) {
                        this.marsHoldTimer = 0;
                        this.setPortalProgressArc(p, 0);
                        this.marsUnlocked = true;
                        playerState.money -= this.marsUnlockCost;
                        playPopSound(880, 0.07);

                        const startPos = new THREE.Vector3(playerState.pos.x, 1.2, playerState.pos.z);
                        const targetPos = new THREE.Vector3(p.x, 1.5, p.z);
                        for (let b = 0; b < 6; b++) {
                            this.spawnFlyingCash(startPos, targetPos);
                        }

                        if (this.onUnlockMars) this.onUnlockMars();
                        this.refreshAllLabels(playerState.money);
                    }
                } else {
                    if (this.marsHoldTimer > 0 || p.progressArc?.visible) {
                        this.marsHoldTimer = 0;
                        this.setPortalProgressArc(p, 0);
                    }
                }
                continue;
            }

            if (!p.locked && d < p.radius) {
                this.onEnterLevel(p.id);
                return;
            }
        }

        // Spots d'améliorations à gauche
        for (const spot of this.upgradeSpots) {
            spot.prop.rotation.y += dt * 1.6;
            spot.prop.position.y = Math.sin(this.elapsed * 3 + spot.z) * 0.14;

            const isMax = this.isSpotMaxed(spot);
            const cost = isMax ? 0 : spot.getCost(spot.level);
            const dist = Math.hypot(playerState.pos.x - spot.x, playerState.pos.z - spot.z);
            const canBuy = !isMax && dist < spot.radius && playerState.money >= cost;

            if (canBuy) {
                const requiredTime = this.getRequiredHoldDuration(spot.streakCount);
                spot.holdTimer += dt;
                this.setSpotProgressArc(spot, spot.holdTimer / requiredTime);

                if (spot.holdTimer >= requiredTime) {
                    spot.holdTimer = 0;
                    spot.streakCount += 1;
                    playerState.money -= cost;
                    spot.level += 1;
                    this.applyUpgradeStats(playerState);
                    playPopSound(Math.min(1400, 920 + spot.streakCount * 40), 0.08);

                    const startPos = new THREE.Vector3(playerState.pos.x, 1.2, playerState.pos.z);
                    const targetPos = new THREE.Vector3(spot.x, 1.3, spot.z);
                    for (let b = 0; b < 4; b++) {
                        this.spawnFlyingCash(startPos, targetPos);
                    }

                    this.refreshAllLabels(playerState.money);
                    this.onProgressChanged(this.getUpgradesMap());

                    if (this.isSpotMaxed(spot) || playerState.money < spot.getCost(spot.level)) {
                        this.resetSpotProgress(spot);
                    } else {
                        this.setSpotProgressArc(spot, 0);
                    }
                }
            } else {
                if (spot.holdTimer > 0 || spot.progressArc.visible) {
                    this.resetSpotProgress(spot);
                }
            }
        }

        // Spots d'outils à droite
        for (const spot of this.toolSpots) {
            spot.prop.rotation.y += dt * 1.6;
            spot.prop.position.y = Math.sin(this.elapsed * 3 + spot.z) * 0.14;

            const dist = Math.hypot(playerState.pos.x - spot.x, playerState.pos.z - spot.z);
            const inside = dist < spot.radius;
            const owned = Boolean(this.toolsState.owned[spot.id]);
            const equipped = this.toolsState.equipped === spot.id;

            if (owned) {
                if (inside && !spot.wasInside && !equipped) {
                    this.toolsState.equipped = spot.id;
                    this.applyToolState(playerState);
                    playPopSound(1100, 0.07);
                    this.refreshAllLabels(playerState.money);
                    if (this.onToolsChanged) this.onToolsChanged(this.getToolsState());
                }
                if (spot.holdTimer > 0 || spot.progressArc.visible) {
                    this.resetSpotProgress(spot);
                }
            } else if (inside && playerState.money >= spot.cost) {
                const requiredTime = this.getRequiredHoldDuration(0);
                spot.holdTimer += dt;
                this.setSpotProgressArc(spot, spot.holdTimer / requiredTime);

                if (spot.holdTimer >= requiredTime) {
                    spot.holdTimer = 0;
                    this.setSpotProgressArc(spot, 0);
                    playerState.money -= spot.cost;
                    this.toolsState.owned[spot.id] = true;
                    this.toolsState.equipped = spot.id;
                    this.applyToolState(playerState);
                    playPopSound(1250, 0.09);

                    const startPos = new THREE.Vector3(playerState.pos.x, 1.2, playerState.pos.z);
                    const targetPos = new THREE.Vector3(spot.x, 1.3, spot.z);
                    for (let b = 0; b < 6; b++) {
                        this.spawnFlyingCash(startPos, targetPos);
                    }

                    this.refreshAllLabels(playerState.money);
                    if (this.onToolsChanged) this.onToolsChanged(this.getToolsState());
                }
            } else {
                if (spot.holdTimer > 0 || spot.progressArc.visible) {
                    this.resetSpotProgress(spot);
                }
            }

            spot.wasInside = inside;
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