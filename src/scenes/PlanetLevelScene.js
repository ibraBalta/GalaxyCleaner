import * as THREE from 'three';
import { playCollectSound, playSellSound } from '../core/audio.js';
import { sdk } from '../core/sdk.js';

function createSeededRandom(seed) {
    let a = seed >>> 0;
    return function () {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function encodeBitset(activeArr) {
    const byteLen = Math.ceil(activeArr.length / 8);
    const bytes = new Uint8Array(byteLen);
    for (let i = 0; i < activeArr.length; i++) {
        if (activeArr[i]) {
            bytes[i >> 3] |= (1 << (i & 7));
        }
    }
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
        bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
}

function decodeBitset(base64, count) {
    try {
        const bin = atob(base64);
        const arr = new Uint8Array(count);
        for (let i = 0; i < count; i++) {
            const byteIdx = i >> 3;
            if (byteIdx < bin.length) {
                arr[i] = (bin.charCodeAt(byteIdx) >> (i & 7)) & 1;
            }
        }
        return arr;
    } catch {
        return null;
    }
}

export class PlanetLevelScene {
    constructor(vehicle, onHUDChange, config = {}) {
        this.scene = new THREE.Scene();
        this.vehicle = vehicle;
        this.onHUDChange = onHUDChange;

        this.arenaHalfSize = config.arenaHalfSize ?? 45;
        this.basePos = (config.basePos ?? new THREE.Vector3(-30, 0, -30)).clone();
        this.baseRadius = config.baseRadius ?? 8.0;
        this.safeShipDistance = this.baseRadius + (config.safeShipMargin ?? 14.0);
        this.saveKey = config.saveKey || 'gc_world_planet_v1';

        this.skyColor = config.skyColor ?? 0x87ceeb;
        this.fogNear = config.fogNear ?? 45;
        this.fogFar = config.fogFar ?? 115;
        this.groundColor = config.groundColor ?? 0x578c46;
        this.groundRoughness = config.groundRoughness ?? 0.92;
        this.fencePostColor = config.fencePostColor ?? 0x5c3a21;
        this.fenceRailColor = config.fenceRailColor ?? 0x7c5030;
        this.padRingColor = config.padRingColor ?? 0x38bdf8;
        this.shipAccentColor = config.shipAccentColor ?? 0x38bdf8;

        this.scene.background = new THREE.Color(this.skyColor);
        this.scene.fog = new THREE.Fog(this.skyColor, this.fogNear, this.fogFar);

        this.itemConfig = {
            count: config.count || 10000,
            seed: config.seed || 1337,
            types: config.types || [
                { name: 'gold', color: 0xffd700, value: 10, weight: 0.65 },
                { name: 'silver', color: 0xe2e8f0, value: 5, weight: 0.25 },
                { name: 'gem', color: 0x38bdf8, value: 25, weight: 0.1 }
            ],
            metalness: config.metalness ?? 0.78,
            roughness: config.roughness ?? 0.22,
            geometry: config.geometry || new THREE.DodecahedronGeometry(0.32, 0),
            pileCount: config.pileCount ?? 24,
            spawnLayout: config.spawnLayout || 'piles',
            rowCount: config.rowCount ?? 18,
            rowSpread: config.rowSpread ?? 0.45,
            rowHeight: config.rowHeight ?? 0.85
        };

        this.sellAccumulator = 0;
        this.sellInitialCargo = 0;
        this.saveCooldown = 0;
        this.worldSaveTimer = 0;
        this.worldDirty = false;
        this.remaining = this.itemConfig.count;
        this.cargoItems = [];
        this.sellingItems = [];
        this.holeOpenProgress = 0;

        this.setupLights();
        this.setupEnvironment();
        this.setupShipBase();
        this.setupItems();
    }

    getSafeRandomPosition(randFn, limit) {
        let x, z;
        let attempts = 0;
        do {
            x = (randFn() * 2 - 1) * limit;
            z = (randFn() * 2 - 1) * limit;
            attempts++;
        } while (Math.hypot(x - this.basePos.x, z - this.basePos.z) < this.safeShipDistance && attempts < 50);

        if (Math.hypot(x - this.basePos.x, z - this.basePos.z) < this.safeShipDistance) {
            x = Math.abs(this.basePos.x) * (this.basePos.x < 0 ? 0.5 : -0.5);
            z = Math.abs(this.basePos.z) * (this.basePos.z < 0 ? 0.5 : -0.5);
        }
        return { x, z };
    }

    setupLights() {
        this.scene.add(new THREE.AmbientLight(0xffffff, 0.65));
        const dirLight = new THREE.DirectionalLight(0xfff5e4, 1.15);
        dirLight.position.set(30, 50, 25);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.width = 2048;
        dirLight.shadow.mapSize.height = 2048;
        dirLight.shadow.camera.near = 10;
        dirLight.shadow.camera.far = 130;
        const d = this.arenaHalfSize + 10;
        dirLight.shadow.camera.left = -d;
        dirLight.shadow.camera.right = d;
        dirLight.shadow.camera.top = d;
        dirLight.shadow.camera.bottom = -d;
        this.scene.add(dirLight);
    }

    setupEnvironment() {
        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(this.arenaHalfSize * 2, this.arenaHalfSize * 2),
            new THREE.MeshStandardMaterial({ color: this.groundColor, roughness: this.groundRoughness })
        );
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.scene.add(ground);

        const fenceGroup = new THREE.Group();
        const postMat = new THREE.MeshStandardMaterial({ color: this.fencePostColor, roughness: 0.8 });
        const railMat = new THREE.MeshStandardMaterial({ color: this.fenceRailColor, roughness: 0.75 });
        const postGeo = new THREE.BoxGeometry(0.6, 2.4, 0.6);

        for (let i = -this.arenaHalfSize; i <= this.arenaHalfSize; i += 3) {
            [
                [i, -this.arenaHalfSize],
                [i, this.arenaHalfSize],
                [-this.arenaHalfSize, i],
                [this.arenaHalfSize, i]
            ].forEach(([x, z]) => {
                const post = new THREE.Mesh(postGeo, postMat);
                post.position.set(x, 1.2, z);
                post.castShadow = true;
                post.receiveShadow = true;
                fenceGroup.add(post);
            });
        }

        const length = this.arenaHalfSize * 2;
        const railH = new THREE.BoxGeometry(length, 0.25, 0.2);
        const railV = new THREE.BoxGeometry(0.2, 0.25, length);
        [0.8, 1.8].forEach((y) => {
            const n = new THREE.Mesh(railH, railMat); n.position.set(0, y, -this.arenaHalfSize); n.castShadow = true;
            const s = new THREE.Mesh(railH, railMat); s.position.set(0, y, this.arenaHalfSize); s.castShadow = true;
            const w = new THREE.Mesh(railV, railMat); w.position.set(-this.arenaHalfSize, y, 0); w.castShadow = true;
            const e = new THREE.Mesh(railV, railMat); e.position.set(this.arenaHalfSize, y, 0); e.castShadow = true;
            fenceGroup.add(n, s, w, e);
        });
        this.scene.add(fenceGroup);
    }

    setupShipBase() {
        const baseGroup = new THREE.Group();
        baseGroup.position.copy(this.basePos);

        const pad = new THREE.Mesh(
            new THREE.CylinderGeometry(this.baseRadius, this.baseRadius + 0.5, 0.2, 48),
            new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.45 })
        );
        pad.position.y = 0.1;
        pad.receiveShadow = true;
        baseGroup.add(pad);

        const innerPad = new THREE.Mesh(
            new THREE.CylinderGeometry(this.baseRadius - 0.8, this.baseRadius - 0.8, 0.22, 48),
            new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.55, roughness: 0.5 })
        );
        innerPad.position.y = 0.11;
        innerPad.receiveShadow = true;
        baseGroup.add(innerPad);

        const ring = new THREE.Mesh(
            new THREE.RingGeometry(this.baseRadius - 0.55, this.baseRadius - 0.15, 48),
            new THREE.MeshBasicMaterial({ color: this.padRingColor, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.24;
        baseGroup.add(ring);

        const holeVoid = new THREE.Mesh(
            new THREE.CircleGeometry(1.7, 32),
            new THREE.MeshBasicMaterial({ color: 0x030712 })
        );
        holeVoid.rotation.x = -Math.PI / 2;
        holeVoid.position.y = 0.23;
        holeVoid.scale.set(0.01, 0.01, 1);
        baseGroup.add(holeVoid);
        this.holeVoid = holeVoid;

        const holeRim = new THREE.Mesh(
            new THREE.RingGeometry(1.55, 1.9, 32),
            new THREE.MeshBasicMaterial({ color: this.padRingColor, side: THREE.DoubleSide })
        );
        holeRim.rotation.x = -Math.PI / 2;
        holeRim.position.y = 0.25;
        holeRim.scale.set(0.01, 0.01, 1);
        baseGroup.add(holeRim);
        this.holeRim = holeRim;

        const shipGroup = new THREE.Group();
        shipGroup.position.set(-5.2, 0.2, -5.2);
        shipGroup.rotation.y = Math.PI / 4;

        const hullMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.25 });
        const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 });
        const glowMat = new THREE.MeshBasicMaterial({ color: this.shipAccentColor });

        const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 4.6, 16), hullMat);
        hull.rotation.x = Math.PI / 2;
        hull.position.y = 1.9;
        hull.castShadow = true;
        shipGroup.add(hull);

        const nose = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.0, 16), darkMetalMat);
        nose.rotation.x = Math.PI / 2;
        nose.position.set(0, 1.9, 3.3);
        nose.castShadow = true;
        shipGroup.add(nose);

        const visor = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.45, 0.9), glowMat);
        visor.position.set(0, 2.45, 2.1);
        shipGroup.add(visor);

        const wings = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.25, 1.8), darkMetalMat);
        wings.position.set(0, 1.7, -0.5);
        wings.castShadow = true;
        shipGroup.add(wings);

        [-1.1, 1.1].forEach((rx) => {
            const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 0.9, 12), darkMetalMat);
            thruster.rotation.x = Math.PI / 2;
            thruster.position.set(rx, 1.8, -2.5);
            shipGroup.add(thruster);

            const core = new THREE.Mesh(new THREE.CircleGeometry(0.45, 12), glowMat);
            core.rotation.y = Math.PI;
            core.position.set(rx, 1.8, -2.96);
            shipGroup.add(core);
        });

        [
            [-1.5, 1.2],
            [1.5, 1.2],
            [-1.5, -1.5],
            [1.5, -1.5]
        ].forEach(([lx, lz]) => {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.3, 8), darkMetalMat);
            leg.position.set(lx, 0.65, lz);
            leg.castShadow = true;
            shipGroup.add(leg);
        });

        baseGroup.add(shipGroup);
        this.scene.add(baseGroup);
    }

    pickItemType(randFn) {
        const r = randFn();
        let acc = 0;
        for (const t of this.itemConfig.types) {
            acc += t.weight;
            if (r <= acc) return t;
        }
        return this.itemConfig.types[this.itemConfig.types.length - 1];
    }

    setupItems() {
        const count = this.itemConfig.count;
        const itemMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            metalness: this.itemConfig.metalness,
            roughness: this.itemConfig.roughness
        });

        this.instancedItems = new THREE.InstancedMesh(this.itemConfig.geometry, itemMat, count);
        this.instancedItems.castShadow = true;
        this.instancedItems.receiveShadow = true;
        this.instancedItems.frustumCulled = false;
        this.instancedItems.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.scene.add(this.instancedItems);

        this.posX = new Float32Array(count);
        this.posY = new Float32Array(count);
        this.posZ = new Float32Array(count);
        this.velX = new Float32Array(count);
        this.velY = new Float32Array(count);
        this.velZ = new Float32Array(count);
        this.rotX = new Float32Array(count);
        this.rotY = new Float32Array(count);
        this.rotZ = new Float32Array(count);
        this.scaleX = new Float32Array(count);
        this.scaleY = new Float32Array(count);
        this.scaleZ = new Float32Array(count);
        this.radiusArr = new Float32Array(count);
        this.valueArr = new Float32Array(count);
        this.colorHexArr = new Uint32Array(count);
        this.active = new Uint8Array(count);

        this.flyGeo = this.itemConfig.geometry;
        this.flyMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            metalness: this.itemConfig.metalness,
            roughness: this.itemConfig.roughness
        });
        this.flyGroup = new THREE.Group();
        this.scene.add(this.flyGroup);

        const CELL_SIZE = 0.85;
        this.CELL_SIZE = CELL_SIZE;
        this.GRID_DIM = Math.ceil((this.arenaHalfSize * 2) / CELL_SIZE);
        this.gridHead = new Int32Array(this.GRID_DIM * this.GRID_DIM);
        this.gridNext = new Int32Array(count);
        this.dummy = new THREE.Object3D();

        this.spawnItems(false);
    }

    scatterDropItems(indices) {
        if (!indices || indices.length === 0) return;

        const limit = this.arenaHalfSize - 1.5;

        for (let k = 0; k < indices.length; k++) {
            const idx = indices[k];
            if (idx < 0 || idx >= this.itemConfig.count) continue;

            const pos = this.getSafeRandomPosition(Math.random, limit);
            const y = this.radiusArr[idx] + 0.4 + Math.random() * 2.2;

            this.active[idx] = 1;
            this.posX[idx] = pos.x;
            this.posY[idx] = y;
            this.posZ[idx] = pos.z;
            this.velX[idx] = 0;
            this.velY[idx] = 0;
            this.velZ[idx] = 0;

            this.dummy.position.set(pos.x, y, pos.z);
            this.dummy.rotation.set(this.rotX[idx], this.rotY[idx], this.rotZ[idx]);
            this.dummy.scale.set(this.scaleX[idx], this.scaleY[idx], this.scaleZ[idx]);
            this.dummy.updateMatrix();
            this.instancedItems.setMatrixAt(idx, this.dummy.matrix);
        }

        let countAlive = 0;
        for (let i = 0; i < this.itemConfig.count; i++) {
            if (this.active[i]) countAlive++;
        }
        this.remaining = countAlive;
        this.instancedItems.instanceMatrix.needsUpdate = true;
    }

    releaseCargoToWorld(playerState) {
        if (this.cargoItems.length === 0) {
            playerState.cargo = 0;
            return;
        }
        const indices = this.cargoItems.map((item) => item.idx);
        this.cargoItems = [];
        playerState.cargo = 0;
        this.scatterDropItems(indices);
        this.saveWorldState();
    }

    saveWorldState() {
        const cargoIndices = this.cargoItems.map((c) => c.idx);
        sdk.saveData(this.saveKey, {
            bits: encodeBitset(this.active),
            cargoIndices
        });
        this.worldDirty = false;
    }

    clearWorldSave() {
        sdk.clearData([this.saveKey]);
    }

    generateItemLayoutPos(i, rand, limit, piles) {
        if (this.itemConfig.spawnLayout === 'rows') {
            const rows = Math.max(2, this.itemConfig.rowCount);
            const spread = this.itemConfig.rowSpread;
            const maxH = this.itemConfig.rowHeight;
            const span = limit * 2;
            const step = span / rows;

            const rowIdx = i % rows;
            const baseRowX = -limit + step * (rowIdx + 0.5);
            const offsetNorm = rand() * 2 - 1;
            const x = Math.max(-limit, Math.min(limit, baseRowX + offsetNorm * spread));
            const z = (rand() * 2 - 1) * limit;
            const ridgeY = (1 - Math.abs(offsetNorm)) * maxH + rand() * 0.25;

            if (Math.hypot(x - this.basePos.x, z - this.basePos.z) >= this.safeShipDistance) {
                return { x, z, yOffset: ridgeY };
            }

            // Si le point tombe dans la zone de sécurité du vaisseau, on le replace sur une ligne hors zone
            for (let attempt = 0; attempt < 25; attempt++) {
                const altRow = Math.floor(rand() * rows);
                const altOff = rand() * 2 - 1;
                const ax = Math.max(-limit, Math.min(limit, -limit + step * (altRow + 0.5) + altOff * spread));
                const az = (rand() * 2 - 1) * limit;
                if (Math.hypot(ax - this.basePos.x, az - this.basePos.z) >= this.safeShipDistance) {
                    return { x: ax, z: az, yOffset: (1 - Math.abs(altOff)) * maxH + rand() * 0.25 };
                }
            }

            const safePos = this.getSafeRandomPosition(rand, limit);
            return { x: safePos.x, z: safePos.z, yOffset: rand() * 0.4 };
        }

        const pile = piles[i % piles.length];
        const angle = rand() * Math.PI * 2;
        const rNorm = Math.pow(rand(), 0.65);
        const dist = rNorm * pile.radius;

        let x = Math.max(-limit, Math.min(limit, pile.x + Math.cos(angle) * dist));
        let z = Math.max(-limit, Math.min(limit, pile.z + Math.sin(angle) * dist));

        if (Math.hypot(x - this.basePos.x, z - this.basePos.z) < this.safeShipDistance) {
            const safePos = this.getSafeRandomPosition(rand, limit);
            x = safePos.x;
            z = safePos.z;
        }

        const coneY = (1 - rNorm) * pile.height + rand() * 0.6;
        return { x, z, yOffset: coneY };
    }

    spawnItems(forceFresh = false) {
        const count = this.itemConfig.count;
        const rand = createSeededRandom(this.itemConfig.seed);
        const tmpColor = new THREE.Color();

        let savedActive = null;
        let savedCargoIndices = [];

        if (!forceFresh) {
            const savedWorld = sdk.loadData(this.saveKey, null);
            if (savedWorld && savedWorld.bits) {
                savedActive = decodeBitset(savedWorld.bits, count);
                if (Array.isArray(savedWorld.cargoIndices)) {
                    savedCargoIndices = savedWorld.cargoIndices;
                }
            }
        } else {
            this.cargoItems = [];
            this.clearWorldSave();
        }

        const limit = this.arenaHalfSize - 1.2;
        const piles = [];
        if (this.itemConfig.spawnLayout !== 'rows') {
            for (let p = 0; p < this.itemConfig.pileCount; p++) {
                const pileRadius = 4.5 + rand() * 3.0;
                let px, pz;
                let attempts = 0;
                do {
                    px = (rand() - 0.5) * (this.arenaHalfSize * 1.7);
                    pz = (rand() - 0.5) * (this.arenaHalfSize * 1.7);
                    attempts++;
                } while (
                    Math.hypot(px - this.basePos.x, pz - this.basePos.z) < this.safeShipDistance + pileRadius &&
                    attempts < 60
                    );
                piles.push({ x: px, z: pz, radius: pileRadius, height: 2.2 + rand() * 1.5 });
            }
        }

        let activeCount = 0;

        for (let i = 0; i < count; i++) {
            const type = this.pickItemType(rand);
            this.valueArr[i] = type.value;
            this.colorHexArr[i] = type.color;

            tmpColor.setHex(type.color);
            this.instancedItems.setColorAt(i, tmpColor);

            const { x, z, yOffset } = this.generateItemLayoutPos(i, rand, limit, piles);

            const baseScale = 0.78 + rand() * 0.45;
            this.scaleX[i] = baseScale * (0.85 + rand() * 0.3);
            this.scaleY[i] = baseScale * (0.75 + rand() * 0.35);
            this.scaleZ[i] = baseScale * (0.85 + rand() * 0.3);
            this.radiusArr[i] = 0.27 * baseScale;

            this.posX[i] = x;
            this.posY[i] = this.radiusArr[i] + yOffset;
            this.posZ[i] = z;
            this.velX[i] = 0;
            this.velY[i] = 0;
            this.velZ[i] = 0;
            this.rotX[i] = rand() * Math.PI * 2;
            this.rotY[i] = rand() * Math.PI * 2;
            this.rotZ[i] = rand() * Math.PI * 2;

            const isAlive = savedActive ? savedActive[i] : 1;
            this.active[i] = isAlive;

            if (isAlive) {
                activeCount++;
                this.dummy.position.set(x, this.posY[i], z);
                this.dummy.rotation.set(this.rotX[i], this.rotY[i], this.rotZ[i]);
                this.dummy.scale.set(this.scaleX[i], this.scaleY[i], this.scaleZ[i]);
            } else {
                this.dummy.position.set(0, -100, 0);
                this.dummy.scale.set(0, 0, 0);
            }
            this.dummy.updateMatrix();
            this.instancedItems.setMatrixAt(i, this.dummy.matrix);
        }

        this.remaining = activeCount;
        this.instancedItems.instanceMatrix.needsUpdate = true;
        if (this.instancedItems.instanceColor) {
            this.instancedItems.instanceColor.needsUpdate = true;
        }

        if (!forceFresh && savedCargoIndices.length > 0) {
            this.cargoItems = [];
            this.scatterDropItems(savedCargoIndices);
            this.saveWorldState();
        }
    }

    spawnFlyingItem(startPos, colorHex, value, scale = 1) {
        const mat = this.flyMat.clone();
        mat.color.setHex(colorHex);
        const mesh = new THREE.Mesh(this.flyGeo, mat);
        mesh.position.copy(startPos);
        mesh.scale.setScalar(scale);
        this.flyGroup.add(mesh);

        this.sellingItems.push({
            mesh,
            start: startPos.clone(),
            target: new THREE.Vector3(this.basePos.x, 0.25, this.basePos.z),
            progress: 0,
            value
        });
    }

    enter(playerState) {
        playerState.cargo = 0;
        this.cargoItems = [];
        this.sellAccumulator = 0;
        this.sellInitialCargo = 0;

        playerState.pos.set(this.basePos.x + 1.8, 0, this.basePos.z + 1.8);
        playerState.vel.set(0, 0, 0);
        playerState.rotation = -Math.PI * 0.75;
        this.vehicle.setEquippedTool(playerState.equippedTool);
        this.vehicle.setSuctionRadius(playerState.suctionRadius);
        this.vehicle.group.position.copy(playerState.pos);
        this.vehicle.group.rotation.y = playerState.rotation;
        this.scene.add(this.vehicle.group);
        this.onHUDChange(false);
    }

    onStepItemPhysics(i, dt, x, y, z, vx, vy, vz, r) {
        return { x, y, z, vx, vy, vz };
    }

    onPlanetUpdate(frameDt, playerState) {}

    update(frameDt, playerState) {
        this.onPlanetUpdate(frameDt, playerState);

        const count = this.itemConfig.count;
        const playerLimit = this.arenaHalfSize - 1.8;
        playerState.pos.x = Math.max(-playerLimit, Math.min(playerLimit, playerState.pos.x));
        playerState.pos.z = Math.max(-playerLimit, Math.min(playerLimit, playerState.pos.z));

        this.vehicle.group.position.copy(playerState.pos);
        this.vehicle.group.rotation.y = playerState.rotation;

        const distToBase = Math.hypot(playerState.pos.x - this.basePos.x, playerState.pos.z - this.basePos.z);
        const playerInCircle = distToBase < this.baseRadius;

        const targetHole = (playerInCircle && playerState.cargo > 0) || this.sellingItems.length > 0 ? 1 : 0;
        this.holeOpenProgress = THREE.MathUtils.lerp(this.holeOpenProgress, targetHole, 12 * frameDt);
        const holeScale = Math.max(0.01, this.holeOpenProgress);
        this.holeVoid.scale.set(holeScale, holeScale, 1);
        this.holeRim.scale.set(holeScale, holeScale, 1);
        this.holeRim.rotation.z += frameDt * 3;

        if (playerInCircle && playerState.cargo > 0) {
            if (this.sellInitialCargo < playerState.cargo) {
                this.sellInitialCargo = playerState.cargo;
            }
            const itemsPerSec = Math.max(90, this.sellInitialCargo / 1.75);
            this.sellAccumulator += frameDt * itemsPerSec;
            const batch = Math.min(playerState.cargo, Math.floor(this.sellAccumulator));

            if (batch > 0) {
                this.sellAccumulator -= batch;
                const backX = playerState.pos.x + Math.sin(playerState.rotation) * 1.4;
                const backZ = playerState.pos.z + Math.cos(playerState.rotation) * 1.4;

                const availableSlots = Math.max(0, 45 - this.sellingItems.length);
                const visualCount = Math.min(batch, availableSlots, 6);
                let instantValue = 0;

                for (let b = 0; b < batch; b++) {
                    const item = this.cargoItems.pop() || { idx: -1, value: 10, color: 0xffd700 };
                    playerState.cargo--;

                    if (b < visualCount) {
                        const jitterPos = new THREE.Vector3(
                            backX + (Math.random() - 0.5) * 0.6,
                            0.9 + Math.random() * 0.4,
                            backZ + (Math.random() - 0.5) * 0.6
                        );
                        this.spawnFlyingItem(jitterPos, item.color, item.value, 1.0);
                    } else {
                        instantValue += item.value;
                    }
                }

                if (instantValue > 0) {
                    playerState.money += instantValue;
                    playSellSound();
                }

                if (playerState.cargo === 0) {
                    this.sellInitialCargo = 0;
                    this.sellAccumulator = 0;
                }

                this.worldDirty = true;
                this.onHUDChange(false);
            }
        } else if (playerState.cargo === 0) {
            this.sellInitialCargo = 0;
            this.sellAccumulator = 0;
        }

        let earnedThisFrame = 0;
        for (let i = this.sellingItems.length - 1; i >= 0; i--) {
            const s = this.sellingItems[i];
            s.progress += frameDt * 4.5;
            const t = Math.min(1, s.progress);
            const ease = t * t;

            s.mesh.position.lerpVectors(s.start, s.target, ease);
            s.mesh.position.y += Math.sin(t * Math.PI) * 1.6;
            s.mesh.rotation.x += frameDt * 12;
            s.mesh.rotation.y += frameDt * 12;
            s.mesh.scale.setScalar(1 - ease * 0.65);

            if (t >= 1) {
                earnedThisFrame += s.value;
                this.flyGroup.remove(s.mesh);
                s.mesh.geometry = null;
                s.mesh.material.dispose();
                this.sellingItems.splice(i, 1);
            }
        }

        if (earnedThisFrame > 0) {
            playerState.money += earnedThisFrame;
            playSellSound();
            this.saveCooldown += frameDt;
            const shouldSave = this.saveCooldown >= 0.5;
            if (shouldSave) {
                this.saveCooldown = 0;
                this.saveWorldState();
            }
            this.onHUDChange(shouldSave);
        }

        const subSteps = 2;
        const dt = frameDt / subSteps;
        const px = playerState.pos.x;
        const pz = playerState.pos.z;
        const pvx = playerState.vel.x;
        const pvz = playerState.vel.z;
        const sucRadSq = playerState.suctionRadius * playerState.suctionRadius;
        const colRadSq = playerState.collectRadius * playerState.collectRadius;
        const itemLimit = this.arenaHalfSize - 0.7;

        const is4WaySuction = playerState.equippedTool === '4way_suction';
        const fwdX = -Math.sin(playerState.rotation);
        const fwdZ = -Math.cos(playerState.rotation);
        const minFrontDot = Math.cos((Math.PI * 0.72) * 0.5);

        let hudDirty = false;
        let collectedThisUpdate = false;

        for (let step = 0; step < subSteps; step++) {
            this.gridHead.fill(-1);
            for (let i = 0; i < count; i++) {
                if (!this.active[i]) continue;
                const gx = Math.floor((this.posX[i] + this.arenaHalfSize) / this.CELL_SIZE);
                const gz = Math.floor((this.posZ[i] + this.arenaHalfSize) / this.CELL_SIZE);
                if (gx >= 0 && gx < this.GRID_DIM && gz >= 0 && gz < this.GRID_DIM) {
                    const cell = gz * this.GRID_DIM + gx;
                    this.gridNext[i] = this.gridHead[cell];
                    this.gridHead[cell] = i;
                }
            }

            for (let i = 0; i < count; i++) {
                if (!this.active[i]) continue;

                let x = this.posX[i];
                let y = this.posY[i];
                let z = this.posZ[i];
                let vx = this.velX[i];
                let vy = this.velY[i];
                let vz = this.velZ[i];
                const r = this.radiusArr[i];

                const distToHole = Math.hypot(x - this.basePos.x, z - this.basePos.z);
                if (distToHole < this.baseRadius) {
                    this.active[i] = 0;
                    this.remaining--;
                    hudDirty = true;
                    this.worldDirty = true;

                    this.dummy.position.set(0, -100, 0);
                    this.dummy.scale.set(0, 0, 0);
                    this.dummy.updateMatrix();
                    this.instancedItems.setMatrixAt(i, this.dummy.matrix);

                    this.spawnFlyingItem(
                        new THREE.Vector3(x, y, z),
                        this.colorHexArr[i],
                        this.valueArr[i],
                        this.scaleX[i]
                    );
                    continue;
                }

                const dx = px - x;
                const dz = pz - z;
                const distSq = dx * dx + dz * dz;

                const minPlayerDist = playerState.bodyRadius + r;
                if (distSq < minPlayerDist * minPlayerDist && y < 1.6) {
                    const dist = Math.sqrt(distSq) || 0.001;
                    const overlap = minPlayerDist - dist;
                    const nx = -dx / dist;
                    const nz = -dz / dist;

                    x += nx * overlap;
                    z += nz * overlap;

                    const impactSpeed = Math.hypot(pvx, pvz);
                    const pushStrength = Math.max(4, impactSpeed * 0.85);
                    vx += nx * pushStrength + pvx * 0.25;
                    vz += nz * pushStrength + pvz * 0.25;
                    vy += Math.min(4.5, impactSpeed * 0.22);
                }

                let inSuctionZone = false;
                let dist = 0;

                if (distSq < sucRadSq && playerState.cargo < playerState.maxCargo) {
                    dist = Math.sqrt(distSq) || 0.001;
                    if (is4WaySuction) {
                        inSuctionZone = true;
                    } else {
                        const dot = ((-dx) * fwdX + (-dz) * fwdZ) / dist;
                        inSuctionZone = dot >= minFrontDot || distSq < colRadSq;
                    }
                }

                if (inSuctionZone) {
                    if (distSq < colRadSq && y < 1.8) {
                        this.active[i] = 0;
                        playerState.cargo++;
                        this.cargoItems.push({
                            idx: i,
                            value: this.valueArr[i],
                            color: this.colorHexArr[i]
                        });
                        this.remaining--;
                        hudDirty = true;
                        this.worldDirty = true;
                        collectedThisUpdate = true;

                        this.dummy.position.set(0, -100, 0);
                        this.dummy.scale.set(0, 0, 0);
                        this.dummy.updateMatrix();
                        this.instancedItems.setMatrixAt(i, this.dummy.matrix);
                        continue;
                    }

                    const factor = 1 - dist / playerState.suctionRadius;
                    const pull = factor * factor * playerState.suctionForce;
                    vx += (dx / dist) * pull * dt;
                    vz += (dz / dist) * pull * dt;
                    vy += (1.1 - y) * 16 * factor * dt;
                } else {
                    vy -= 30 * dt;
                }

                const custom = this.onStepItemPhysics(i, dt, x, y, z, vx, vy, vz, r);
                x = custom.x;
                y = custom.y;
                z = custom.z;
                vx = custom.vx;
                vy = custom.vy;
                vz = custom.vz;

                const gx = Math.floor((x + this.arenaHalfSize) / this.CELL_SIZE);
                const gz = Math.floor((z + this.arenaHalfSize) / this.CELL_SIZE);

                for (let oz = -1; oz <= 1; oz++) {
                    const nz = gz + oz;
                    if (nz < 0 || nz >= this.GRID_DIM) continue;
                    for (let ox = -1; ox <= 1; ox++) {
                        const nx = gx + ox;
                        if (nx < 0 || nx >= this.GRID_DIM) continue;

                        let j = this.gridHead[nz * this.GRID_DIM + nx];
                        while (j !== -1) {
                            if (j > i) {
                                const cdx = x - this.posX[j];
                                const cdy = y - this.posY[j];
                                const cdz = z - this.posZ[j];
                                const targetDist = r + this.radiusArr[j];
                                const cDistSq = cdx * cdx + cdy * cdy + cdz * cdz;

                                if (cDistSq < targetDist * targetDist && cDistSq > 0.00001) {
                                    const cDist = Math.sqrt(cDistSq);
                                    const invDist = 1 / cDist;
                                    const nx3 = cdx * invDist;
                                    const ny3 = cdy * invDist;
                                    const nz3 = cdz * invDist;

                                    const overlap = (targetDist - cDist) * 0.48;
                                    x += nx3 * overlap;
                                    y += ny3 * overlap;
                                    z += nz3 * overlap;
                                    this.posX[j] -= nx3 * overlap;
                                    this.posY[j] -= ny3 * overlap;
                                    this.posZ[j] -= nz3 * overlap;

                                    const rvx = vx - this.velX[j];
                                    const rvy = vy - this.velY[j];
                                    const rvz = vz - this.velZ[j];
                                    const velAlongNormal = rvx * nx3 + rvy * ny3 + rvz * nz3;

                                    if (velAlongNormal < 0) {
                                        const impulse = -1.18 * velAlongNormal * 0.5;
                                        vx += nx3 * impulse;
                                        vy += ny3 * impulse;
                                        vz += nz3 * impulse;
                                        this.velX[j] -= nx3 * impulse;
                                        this.velY[j] -= ny3 * impulse;
                                        this.velZ[j] -= nz3 * impulse;

                                        const friction = 0.12;
                                        vx -= (rvx - velAlongNormal * nx3) * friction;
                                        vz -= (rvz - velAlongNormal * nz3) * friction;
                                        this.velX[j] += (rvx - velAlongNormal * nx3) * friction;
                                        this.velZ[j] += (rvz - velAlongNormal * nz3) * friction;
                                    }
                                }
                            }
                            j = this.gridNext[j];
                        }
                    }
                }

                x += vx * dt;
                y += vy * dt;
                z += vz * dt;

                if (y < r) {
                    y = r;
                    vy = vy < -1.8 ? -vy * 0.25 : 0;
                    const groundFriction = Math.pow(0.015, dt);
                    vx *= groundFriction;
                    vz *= groundFriction;
                } else {
                    const airDamp = Math.pow(0.25, dt);
                    vx *= airDamp;
                    vz *= airDamp;
                    vy *= Math.pow(0.65, dt);
                }

                if (x < -itemLimit) { x = -itemLimit; vx = Math.abs(vx) * 0.4; }
                if (x > itemLimit) { x = itemLimit; vx = -Math.abs(vx) * 0.4; }
                if (z < -itemLimit) { z = -itemLimit; vz = Math.abs(vz) * 0.4; }
                if (z > itemLimit) { z = itemLimit; vz = -Math.abs(vz) * 0.4; }

                this.rotX[i] += vz * dt * 2.8;
                this.rotZ[i] -= vx * dt * 2.8;

                this.posX[i] = x;
                this.posY[i] = y;
                this.posZ[i] = z;
                this.velX[i] = vx;
                this.velY[i] = vy;
                this.velZ[i] = vz;
            }
        }

        if (collectedThisUpdate) {
            playCollectSound(playerState.cargo);
        }

        for (let i = 0; i < count; i++) {
            if (!this.active[i]) continue;
            this.dummy.position.set(this.posX[i], this.posY[i], this.posZ[i]);
            this.dummy.rotation.set(this.rotX[i], this.rotY[i], this.rotZ[i]);
            this.dummy.scale.set(this.scaleX[i], this.scaleY[i], this.scaleZ[i]);
            this.dummy.updateMatrix();
            this.instancedItems.setMatrixAt(i, this.dummy.matrix);
        }

        this.instancedItems.instanceMatrix.needsUpdate = true;
        if (hudDirty) this.onHUDChange(false);

        if (this.worldDirty) {
            this.worldSaveTimer += frameDt;
            if (this.worldSaveTimer >= 2.0) {
                this.worldSaveTimer = 0;
                this.saveWorldState();
            }
        }
    }
}