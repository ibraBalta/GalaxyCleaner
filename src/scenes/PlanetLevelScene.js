import * as THREE from 'three';
import { playCollectSound, playSellSound } from '../core/audio.js';
import { sdk } from '../core/sdk.js';
import { encodeBitset, decodeBitset, buildPlanetArena, buildShipBase } from './planetHelpers.js';

function deterministic01(n) {
    let x = Math.imul((n + 1) ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35) >>> 0;
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
}

export class PlanetLevelScene {
    constructor(vehicle, onHUDChange, config = {}) {
        this.scene = new THREE.Scene();
        this.vehicle = vehicle;
        this.onHUDChange = onHUDChange;
        this.onWorldCleared = config.onWorldCleared || null;

        this.arenaHalfSize = config.arenaHalfSize ?? 45;
        this.basePos = (config.basePos ?? new THREE.Vector3(-30, 0, -30)).clone();
        this.baseRadius = config.baseRadius ?? 8.0;
        this.safeShipDistance = this.baseRadius + (config.safeShipMargin ?? 14.0);
        this.saveKey = config.saveKey || 'gc_world_planet_v1';

        const skyColor = config.skyColor ?? 0x87ceeb;
        this.scene.background = new THREE.Color(skyColor);
        this.scene.fog = new THREE.Fog(skyColor, config.fogNear ?? 45, config.fogFar ?? 115);

        this.itemConfig = {
            count: config.count || 10000,
            targetTotalValue: config.targetTotalValue ?? null,
            types: config.types || [
                { name: 'gold', color: 0xffd700, value: 10, weight: 0.65 },
                { name: 'silver', color: 0xe2e8f0, value: 5, weight: 0.25 },
                { name: 'gem', color: 0x38bdf8, value: 22, weight: 0.1 }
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
        this.worldClearedTriggered = false;
        this.remaining = this.itemConfig.count;
        this.cargoItems = [];
        this.sellingItems = [];
        this.holeOpenProgress = 0;

        this.setupLights();
        buildPlanetArena(this.scene, {
            arenaHalfSize: this.arenaHalfSize,
            groundColor: config.groundColor ?? 0x578c46,
            groundRoughness: config.groundRoughness ?? 0.92,
            fenceStyle: config.fenceStyle ?? 'wood',
            fencePostColor: config.fencePostColor ?? 0x5c3a21,
            fenceRailColor: config.fenceRailColor ?? 0x7c5030,
            wallBaseColor: config.wallBaseColor,
            wallTopColor: config.wallTopColor
        });
        const { holeVoid, holeRim } = buildShipBase(this.scene, {
            basePos: this.basePos,
            baseRadius: this.baseRadius,
            padRingColor: config.padRingColor ?? 0x38bdf8,
            shipAccentColor: config.shipAccentColor ?? 0x38bdf8
        });
        this.holeVoid = holeVoid;
        this.holeRim = holeRim;
        this.setupItems();
        this.setupSuctionParticles();
    }

    setupLights() {
        this.scene.add(new THREE.AmbientLight(0xffffff, 0.65));
        const dir = new THREE.DirectionalLight(0xfff5e4, 1.15);
        dir.position.set(30, 50, 25);
        dir.castShadow = true;
        dir.shadow.mapSize.set(2048, 2048);
        dir.shadow.camera.near = 10;
        dir.shadow.camera.far = 130;
        const d = this.arenaHalfSize + 10;
        Object.assign(dir.shadow.camera, { left: -d, right: d, top: d, bottom: -d });
        this.scene.add(dir);
    }

    setupSuctionParticles() {
        this.MAX_AIR_PARTICLES = 140;
        const geo = new THREE.BoxGeometry(0.055, 0.055, 0.55);
        const mat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.65,
            depthWrite: false
        });
        this.airMesh = new THREE.InstancedMesh(geo, mat, this.MAX_AIR_PARTICLES);
        this.airMesh.frustumCulled = false;
        this.airMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.scene.add(this.airMesh);

        this.airActive = new Uint8Array(this.MAX_AIR_PARTICLES);
        this.airStart = new Float32Array(this.MAX_AIR_PARTICLES * 3);
        this.airProg = new Float32Array(this.MAX_AIR_PARTICLES);
        this.airSpeed = new Float32Array(this.MAX_AIR_PARTICLES);
        this.airCursor = 0;
        this.airSpawnBudget = 0;
        this.airDummy = new THREE.Object3D();
        this.airVecStart = new THREE.Vector3();
        this.airVecTarget = new THREE.Vector3();
        this.airVecPos = new THREE.Vector3();

        for (let i = 0; i < this.MAX_AIR_PARTICLES; i++) {
            this.airDummy.position.set(0, -100, 0);
            this.airDummy.scale.set(0, 0, 0);
            this.airDummy.updateMatrix();
            this.airMesh.setMatrixAt(i, this.airDummy.matrix);
        }
        this.airMesh.instanceMatrix.needsUpdate = true;
    }

    spawnAirStreak(x, y, z) {
        const idx = this.airCursor;
        this.airCursor = (this.airCursor + 1) % this.MAX_AIR_PARTICLES;
        this.airActive[idx] = 1;
        this.airStart[idx * 3] = x + (Math.random() - 0.5) * 0.45;
        this.airStart[idx * 3 + 1] = y + (Math.random() - 0.5) * 0.25;
        this.airStart[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.45;
        this.airProg[idx] = 0;
        this.airSpeed[idx] = 2.6 + Math.random() * 1.4;
    }

    updateAirStreaks(dt, playerState) {
        const is4Way = playerState.equippedTool === '4way_suction';
        this.airMesh.material.color.setHex(is4Way ? 0xe879f9 : 0xe0f2fe);

        const fwdX = -Math.sin(playerState.rotation);
        const fwdZ = -Math.cos(playerState.rotation);
        const rightX = -fwdZ;
        const rightZ = fwdX;
        const px = playerState.pos.x;
        const pz = playerState.pos.z;

        let dirty = false;
        for (let i = 0; i < this.MAX_AIR_PARTICLES; i++) {
            if (!this.airActive[i]) continue;
            dirty = true;
            this.airProg[i] += dt * this.airSpeed[i];

            if (this.airProg[i] >= 1) {
                this.airActive[i] = 0;
                this.airDummy.position.set(0, -100, 0);
                this.airDummy.scale.set(0, 0, 0);
                this.airDummy.updateMatrix();
                this.airMesh.setMatrixAt(i, this.airDummy.matrix);
                continue;
            }

            const sx = this.airStart[i * 3];
            const sy = this.airStart[i * 3 + 1];
            const sz = this.airStart[i * 3 + 2];

            let tx = px + fwdX * 1.35;
            let tz = pz + fwdZ * 1.35;
            if (is4Way) {
                const relX = sx - px;
                const relZ = sz - pz;
                const dFwd = relX * fwdX + relZ * fwdZ;
                const dRight = relX * rightX + relZ * rightZ;
                if (Math.abs(dFwd) >= Math.abs(dRight)) {
                    const sign = dFwd >= 0 ? 1 : -1;
                    tx = px + fwdX * 1.45 * sign;
                    tz = pz + fwdZ * 1.45 * sign;
                } else {
                    const sign = dRight >= 0 ? 1 : -1;
                    tx = px + rightX * 1.45 * sign;
                    tz = pz + rightZ * 1.45 * sign;
                }
            }

            const t = this.airProg[i];
            const ease = t * t;
            this.airVecStart.set(sx, sy, sz);
            this.airVecTarget.set(tx, 0.65, tz);
            this.airVecPos.lerpVectors(this.airVecStart, this.airVecTarget, ease);
            this.airVecPos.y += Math.sin(t * Math.PI) * 0.22;

            this.airDummy.position.copy(this.airVecPos);
            this.airDummy.lookAt(this.airVecTarget);
            const fade = Math.sin(t * Math.PI);
            this.airDummy.scale.set(fade, fade, 0.5 + fade * 1.1);
            this.airDummy.updateMatrix();
            this.airMesh.setMatrixAt(i, this.airDummy.matrix);
        }

        if (dirty) this.airMesh.instanceMatrix.needsUpdate = true;
    }

    getFixedSafePosition(index, limit) {
        const u1 = deterministic01(index * 7 + 1);
        const u2 = deterministic01(index * 7 + 2);
        let x = (u1 * 2 - 1) * limit;
        let z = (u2 * 2 - 1) * limit;

        if (Math.hypot(x - this.basePos.x, z - this.basePos.z) < this.safeShipDistance) {
            const angle = deterministic01(index * 7 + 3) * Math.PI * 2;
            const dist = this.safeShipDistance + 2.5 + deterministic01(index * 7 + 4) * (limit * 0.5);
            x = Math.max(-limit, Math.min(limit, this.basePos.x + Math.cos(angle) * dist));
            z = Math.max(-limit, Math.min(limit, this.basePos.z + Math.sin(angle) * dist));
        }
        return { x, z };
    }

    buildPlannedItemList(count) {
        const types = this.itemConfig.types;
        const target = this.itemConfig.targetTotalValue;
        const n = types.length;

        if (target == null || n === 0) {
            const list = new Array(count);
            for (let i = 0; i < count; i++) {
                const mix = deterministic01(i * 17 + 9);
                const posInRatio = ((i * 0.6180339887498949 + mix * 0.35) % 1 + 1) % 1;
                let acc = 0;
                let chosen = types[n - 1];
                for (const t of types) {
                    acc += t.weight;
                    if (posInRatio <= acc) {
                        chosen = t;
                        break;
                    }
                }
                list[i] = chosen;
            }
            return list;
        }

        const counts = new Array(n).fill(0);
        let assigned = 0;
        for (let t = 0; t < n - 1; t++) {
            counts[t] = Math.round(count * types[t].weight);
            assigned += counts[t];
        }
        counts[n - 1] = Math.max(0, count - assigned);

        let currentSum = 0;
        for (let t = 0; t < n; t++) {
            currentSum += counts[t] * types[t].value;
        }

        let diff = target - currentSum;
        let guard = count * 4;
        const visited = new Set();
        while (diff !== 0 && guard-- > 0) {
            visited.add(diff);
            let bestFrom = -1;
            let bestTo = -1;
            let bestNewDiff = diff;
            let minNewAbsDiff = Infinity;

            for (let from = 0; from < n; from++) {
                if (counts[from] <= 0) continue;
                for (let to = 0; to < n; to++) {
                    if (from === to) continue;
                    const delta = types[to].value - types[from].value;
                    const newDiff = diff - delta;
                    if (!visited.has(newDiff) && Math.abs(newDiff) < minNewAbsDiff) {
                        minNewAbsDiff = Math.abs(newDiff);
                        bestNewDiff = newDiff;
                        bestFrom = from;
                        bestTo = to;
                    }
                }
            }

            if (bestFrom === -1) break;
            counts[bestFrom]--;
            counts[bestTo]++;
            diff = bestNewDiff;
        }

        const planned = new Array(count);
        let cursor = 0;
        for (let t = 0; t < n; t++) {
            for (let k = 0; k < counts[t]; k++) {
                planned[cursor++] = types[t];
            }
        }

        for (let i = count - 1; i > 0; i--) {
            const j = Math.floor(deterministic01(i * 31 + 17) * (i + 1));
            const tmp = planned[i];
            planned[i] = planned[j];
            planned[j] = tmp;
        }

        return planned;
    }

    buildFurrowSpots(furrowLimit, rows) {
        const spots = [];
        const span = furrowLimit * 2;
        const step = span / rows;
        const zStep = 0.85;

        for (let r = 0; r < rows; r++) {
            const rowCenterX = -furrowLimit + step * (r + 0.5);
            for (let z = -furrowLimit; z <= furrowLimit; z += zStep) {
                if (Math.hypot(rowCenterX - this.basePos.x, z - this.basePos.z) < this.safeShipDistance) {
                    continue;
                }
                spots.push({ rowIdx: r, rowCenterX, z });
            }
        }
        return spots;
    }

    setupItems() {
        const count = this.itemConfig.count;
        const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: this.itemConfig.metalness, roughness: this.itemConfig.roughness });

        this.instancedItems = new THREE.InstancedMesh(this.itemConfig.geometry, mat, count);
        this.instancedItems.castShadow = this.instancedItems.receiveShadow = true;
        this.instancedItems.frustumCulled = false;
        this.instancedItems.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.scene.add(this.instancedItems);

        for (const k of ['posX', 'posY', 'posZ', 'velX', 'velY', 'velZ', 'rotX', 'rotY', 'rotZ', 'scaleX', 'scaleY', 'scaleZ', 'radiusArr', 'valueArr']) {
            this[k] = new Float32Array(count);
        }
        this.colorHexArr = new Uint32Array(count);
        this.active = new Uint8Array(count);

        this.flyGeo = this.itemConfig.geometry;
        this.flyMat = mat.clone();
        this.flyGroup = new THREE.Group();
        this.scene.add(this.flyGroup);

        this.CELL_SIZE = 0.85;
        this.GRID_DIM = Math.ceil((this.arenaHalfSize * 2) / this.CELL_SIZE);
        this.gridHead = new Int32Array(this.GRID_DIM * this.GRID_DIM);
        this.gridNext = new Int32Array(count);
        this.dummy = new THREE.Object3D();

        this.spawnItems(false);
    }

    syncInstanceMatrix(i) {
        if (this.active[i]) {
            this.dummy.position.set(this.posX[i], this.posY[i], this.posZ[i]);
            this.dummy.rotation.set(this.rotX[i], this.rotY[i], this.rotZ[i]);
            this.dummy.scale.set(this.scaleX[i], this.scaleY[i], this.scaleZ[i]);
        } else {
            this.dummy.position.set(0, -100, 0);
            this.dummy.scale.set(0, 0, 0);
        }
        this.dummy.updateMatrix();
        this.instancedItems.setMatrixAt(i, this.dummy.matrix);
    }

    scatterDropItems(indices) {
        if (!indices?.length) return;
        const limit = this.arenaHalfSize - 1.5;

        for (let k = 0; k < indices.length; k++) {
            const idx = indices[k];
            if (idx < 0 || idx >= this.itemConfig.count) continue;
            const pos = this.getFixedSafePosition(idx * 13 + k, limit);
            this.active[idx] = 1;
            this.posX[idx] = pos.x;
            this.posY[idx] = this.radiusArr[idx] + 0.5;
            this.posZ[idx] = pos.z;
            this.velX[idx] = this.velY[idx] = this.velZ[idx] = 0;
            this.syncInstanceMatrix(idx);
        }

        let alive = 0;
        for (let i = 0; i < this.itemConfig.count; i++) if (this.active[i]) alive++;
        this.remaining = alive;
        if (alive > 0) this.worldClearedTriggered = false;
        this.instancedItems.instanceMatrix.needsUpdate = true;
    }

    releaseCargoToWorld(playerState) {
        if (!this.cargoItems.length) {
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
        sdk.saveData(this.saveKey, {
            bits: encodeBitset(this.active),
            cargoIndices: this.cargoItems.map((c) => c.idx)
        });
        this.worldDirty = false;
    }

    clearWorldSave() {
        sdk.clearData([this.saveKey]);
    }

    generateFixedLayoutPos(i, count, limit, piles, furrowSpots = null) {
        if (this.itemConfig.spawnLayout === 'rows') {
            const furrowLimit = this.arenaHalfSize - 1.2;
            const maxSpread = 0.48;
            const maxH = this.itemConfig.rowHeight;
            const spots = furrowSpots && furrowSpots.length > 0
                ? furrowSpots
                : this.buildFurrowSpots(furrowLimit, Math.max(2, this.itemConfig.rowCount));

            const spot = spots[i % spots.length];
            const jitterX = (deterministic01(i * 5 + 1) * 2 - 1) * maxSpread;
            const jitterZ = (deterministic01(i * 5 + 2) * 2 - 1) * 0.42;

            let x = Math.max(-furrowLimit, Math.min(furrowLimit, spot.rowCenterX + jitterX));
            let z = Math.max(-furrowLimit, Math.min(furrowLimit, spot.z + jitterZ));

            if (Math.hypot(x - this.basePos.x, z - this.basePos.z) < this.safeShipDistance) {
                x = spot.rowCenterX;
                z = spot.z;
            }

            const normOff = Math.min(1, Math.abs(jitterX) / maxSpread);
            return { x, z, yOffset: (1 - normOff) * maxH };
        }

        const pile = piles[i % piles.length];
        const goldenAngle = i * 2.399963229728653;
        const rNorm = Math.sqrt(((i % 128) + 0.5) / 128);
        let x = Math.max(-limit, Math.min(limit, pile.x + Math.cos(goldenAngle) * rNorm * pile.radius));
        let z = Math.max(-limit, Math.min(limit, pile.z + Math.sin(goldenAngle) * rNorm * pile.radius));
        if (Math.hypot(x - this.basePos.x, z - this.basePos.z) < this.safeShipDistance) {
            const safe = this.getFixedSafePosition(i, limit);
            x = safe.x;
            z = safe.z;
        }
        return { x, z, yOffset: (1 - rNorm) * pile.height };
    }

    spawnItems(forceFresh = false) {
        const count = this.itemConfig.count;
        const tmpColor = new THREE.Color();
        const plannedItems = this.buildPlannedItemList(count);

        let savedActive = null;
        let savedCargoIndices = [];
        if (!forceFresh) {
            const saved = sdk.loadData(this.saveKey, null);
            if (saved?.bits) {
                savedActive = decodeBitset(saved.bits, count);
                if (Array.isArray(saved.cargoIndices)) savedCargoIndices = saved.cargoIndices;
            }
        } else {
            this.cargoItems = [];
            this.worldClearedTriggered = false;
            this.worldDirty = false;
            this.worldSaveTimer = 0;
            this.saveCooldown = 0;
            this.sellAccumulator = 0;
            this.sellInitialCargo = 0;
            for (const s of this.sellingItems) {
                this.flyGroup.remove(s.mesh);
                s.mesh.geometry = null;
                s.mesh.material.dispose();
            }
            this.sellingItems = [];
            this.clearWorldSave();
        }

        const limit = this.arenaHalfSize - 1.2;
        const piles = [];
        const furrowSpots = this.itemConfig.spawnLayout === 'rows'
            ? this.buildFurrowSpots(this.arenaHalfSize - 1.2, Math.max(2, this.itemConfig.rowCount))
            : null;

        if (this.itemConfig.spawnLayout !== 'rows') {
            for (let p = 0; p < this.itemConfig.pileCount; p++) {
                const radius = 4.5 + ((p * 37) % 30) / 10;
                const angle = p * 2.399963229728653;
                const dist = 12 + ((p * 29) % (this.arenaHalfSize - 16));
                let px = Math.max(-limit, Math.min(limit, Math.cos(angle) * dist));
                let pz = Math.max(-limit, Math.min(limit, Math.sin(angle) * dist));
                if (Math.hypot(px - this.basePos.x, pz - this.basePos.z) < this.safeShipDistance + radius) {
                    const safe = this.getFixedSafePosition(p * 97 + 11, limit);
                    px = safe.x;
                    pz = safe.z;
                }
                piles.push({ x: px, z: pz, radius, height: 2.2 + ((p * 19) % 15) / 10 });
            }
        }

        let activeCount = 0;

        for (let i = 0; i < count; i++) {
            const type = plannedItems[i];
            this.valueArr[i] = type.value;
            this.colorHexArr[i] = type.color;
            tmpColor.setHex(type.color);
            this.instancedItems.setColorAt(i, tmpColor);

            const { x, z, yOffset } = this.generateFixedLayoutPos(i, count, limit, piles, furrowSpots);
            const s = 0.85 + ((i * 13) % 25) / 100;
            this.scaleX[i] = s;
            this.scaleY[i] = s * 0.9;
            this.scaleZ[i] = s;
            this.radiusArr[i] = 0.27 * s;

            this.posX[i] = x;
            this.posY[i] = this.radiusArr[i] + yOffset;
            this.posZ[i] = z;
            this.velX[i] = this.velY[i] = this.velZ[i] = 0;
            this.rotX[i] = (i * 0.7) % (Math.PI * 2);
            this.rotY[i] = (i * 1.1) % (Math.PI * 2);
            this.rotZ[i] = (i * 0.4) % (Math.PI * 2);

            const isActive = savedActive ? savedActive[i] : 1;
            this.active[i] = isActive;
            if (isActive) activeCount++;
            this.syncInstanceMatrix(i);
        }

        this.remaining = activeCount;
        this.worldClearedTriggered = activeCount === 0 && savedCargoIndices.length === 0;
        this.instancedItems.instanceMatrix.needsUpdate = true;
        if (this.instancedItems.instanceColor) this.instancedItems.instanceColor.needsUpdate = true;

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
        this.sellingItems.push({ mesh, start: startPos.clone(), target: new THREE.Vector3(this.basePos.x, 0.25, this.basePos.z), progress: 0, value });
    }

    enter(playerState) {
        playerState.cargo = 0;
        this.cargoItems = [];
        this.sellAccumulator = this.sellInitialCargo = 0;
        this.airActive?.fill(0);

        playerState.pos.set(this.basePos.x + 1.8, 0, this.basePos.z + 1.8);
        playerState.vel.set(0, 0, 0);
        playerState.rotation = -Math.PI * 0.75;
        this.vehicle.setEquippedTool(playerState.equippedTool);
        this.vehicle.setForkScale(playerState.pushWidthScale || 1, playerState.pushLengthScale || 1);
        this.vehicle.setSuctionRadius(playerState.suctionRadius);
        this.vehicle.group.position.copy(playerState.pos);
        this.vehicle.group.rotation.y = playerState.rotation;
        this.scene.add(this.vehicle.group);
        this.onHUDChange(false);
    }

    onStepItemPhysics(i, dt, x, y, z, vx, vy, vz, r) { return { x, y, z, vx, vy, vz }; }
    onPlanetPhysicsPostStep(dt, playerState) {}
    onPlanetUpdate(frameDt, playerState) {}

    checkWorldCleared(playerState) {
        if (!this.worldClearedTriggered && this.remaining === 0 && playerState.cargo === 0 && this.sellingItems.length === 0) {
            this.worldClearedTriggered = true;
            this.saveWorldState();
            this.onWorldCleared?.();
        }
    }

    updateSelling(frameDt, playerState, playerInCircle) {
        const targetHole = (playerInCircle && playerState.cargo > 0) || this.sellingItems.length > 0 ? 1 : 0;
        this.holeOpenProgress = THREE.MathUtils.lerp(this.holeOpenProgress, targetHole, 12 * frameDt);
        const hs = Math.max(0.01, this.holeOpenProgress);
        this.holeVoid.scale.set(hs, hs, 1);
        this.holeRim.scale.set(hs, hs, 1);
        this.holeRim.rotation.z += frameDt * 3;

        if (playerInCircle && playerState.cargo > 0) {
            if (this.sellInitialCargo < playerState.cargo) this.sellInitialCargo = playerState.cargo;
            this.sellAccumulator += frameDt * Math.max(90, this.sellInitialCargo / 1.75);
            const batch = Math.min(playerState.cargo, Math.floor(this.sellAccumulator));

            if (batch > 0) {
                this.sellAccumulator -= batch;
                const backX = playerState.pos.x + Math.sin(playerState.rotation) * 1.4;
                const backZ = playerState.pos.z + Math.cos(playerState.rotation) * 1.4;
                const visualCount = Math.min(batch, Math.max(0, 45 - this.sellingItems.length), 6);
                let instantValue = 0;

                for (let b = 0; b < batch; b++) {
                    const item = this.cargoItems.pop() || { idx: -1, value: 10, color: 0xffd700 };
                    playerState.cargo--;
                    if (b < visualCount) {
                        this.spawnFlyingItem(new THREE.Vector3(backX + (Math.random() - 0.5) * 0.6, 0.9 + Math.random() * 0.4, backZ + (Math.random() - 0.5) * 0.6), item.color, item.value, 1.0);
                    } else {
                        instantValue += item.value;
                    }
                }
                if (instantValue > 0) {
                    playerState.money += instantValue;
                    playSellSound();
                }
                if (playerState.cargo === 0) this.sellInitialCargo = this.sellAccumulator = 0;
                this.worldDirty = true;
                this.onHUDChange(false);
            }
        } else if (playerState.cargo === 0) {
            this.sellInitialCargo = this.sellAccumulator = 0;
        }

        let earned = 0;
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
                earned += s.value;
                this.flyGroup.remove(s.mesh);
                s.mesh.geometry = null;
                s.mesh.material.dispose();
                this.sellingItems.splice(i, 1);
            }
        }

        if (earned > 0) {
            playerState.money += earned;
            playSellSound();
            this.saveCooldown += frameDt;
            const shouldSave = this.saveCooldown >= 0.5;
            if (shouldSave) {
                this.saveCooldown = 0;
                this.saveWorldState();
            }
            this.onHUDChange(shouldSave);
        }

        this.checkWorldCleared(playerState);
    }

    update(frameDt, playerState) {
        this.onPlanetUpdate(frameDt, playerState);

        const count = this.itemConfig.count;
        const pLim = this.arenaHalfSize - 1.8;
        playerState.pos.x = Math.max(-pLim, Math.min(pLim, playerState.pos.x));
        playerState.pos.z = Math.max(-pLim, Math.min(pLim, playerState.pos.z));
        this.vehicle.group.position.copy(playerState.pos);
        this.vehicle.group.rotation.y = playerState.rotation;

        const inBase = Math.hypot(playerState.pos.x - this.basePos.x, playerState.pos.z - this.basePos.z) < this.baseRadius;
        this.updateSelling(frameDt, playerState, inBase);

        const subSteps = 2;
        const dt = frameDt / subSteps;
        const { x: px, z: pz } = playerState.pos;
        const { x: pvx, z: pvz } = playerState.vel;
        const sucRadSq = (playerState.suctionRadius || 0) ** 2;
        const colRadSq = playerState.collectRadius ** 2;
        const itemLimit = this.arenaHalfSize - 0.7;
        const is4Way = playerState.equippedTool === '4way_suction';
        const isTwinFork = playerState.equippedTool === 'twin_fork';
        const wScale = playerState.pushWidthScale || 1;
        const lScale = playerState.pushLengthScale || 1;
        const pushForce = playerState.pushForce || 0;
        const fwdX = -Math.sin(playerState.rotation);
        const fwdZ = -Math.cos(playerState.rotation);
        const rightX = -fwdZ;
        const rightZ = fwdX;
        const minFrontDot = Math.cos((Math.PI * 0.72) * 0.5);

        const forkHalfW = 1.44 * wScale;
        const forkFrontDist = (1.1 + 0.78 * lScale);
        const forkMinDist = (1.1 + 0.36 * lScale);
        const forkMaxY = 1.35 * (1 + (wScale - 1) * 0.25);

        this.airSpawnBudget = Math.min(8, this.airSpawnBudget + frameDt * 55);

        let hudDirty = false;
        let collected = false;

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
                let x = this.posX[i], y = this.posY[i], z = this.posZ[i];
                let vx = this.velX[i], vy = this.velY[i], vz = this.velZ[i];
                const r = this.radiusArr[i];

                if (Math.hypot(x - this.basePos.x, z - this.basePos.z) < this.baseRadius) {
                    this.active[i] = 0;
                    this.remaining--;
                    hudDirty = this.worldDirty = true;
                    this.syncInstanceMatrix(i);
                    this.spawnFlyingItem(new THREE.Vector3(x, y, z), this.colorHexArr[i], this.valueArr[i], this.scaleX[i]);
                    continue;
                }

                const dx = px - x, dz = pz - z;
                const distSq = dx * dx + dz * dz;
                const minPD = playerState.bodyRadius + r;

                if (distSq < minPD * minPD && y < 1.6) {
                    const dist = Math.sqrt(distSq) || 0.001;
                    const nx = -dx / dist, nz = -dz / dist;
                    x += nx * (minPD - dist);
                    z += nz * (minPD - dist);
                    const imp = Math.hypot(pvx, pvz);
                    const push = Math.max(4, imp * 0.85);
                    vx += nx * push + pvx * 0.25;
                    vz += nz * push + pvz * 0.25;
                    vy += Math.min(4.5, imp * 0.22);
                }

                if (isTwinFork && y < forkMaxY) {
                    const relX = -dx;
                    const relZ = -dz;
                    const along = relX * fwdX + relZ * fwdZ;
                    const lat = relX * rightX + relZ * rightZ;
                    const absLat = Math.abs(lat);

                    if (along >= forkMinDist - r && along <= forkFrontDist + r && absLat <= forkHalfW + r) {
                        const targetAlong = forkFrontDist + r;
                        if (along < targetAlong) {
                            const deltaA = Math.min(targetAlong - along, 0.28);
                            x += fwdX * deltaA;
                            z += fwdZ * deltaA;
                        }
                        if (absLat > forkHalfW - r * 0.35) {
                            const signL = lat >= 0 ? 1 : -1;
                            const inward = Math.min(absLat - (forkHalfW - r * 0.35), 0.16);
                            x -= rightX * signL * inward;
                            z -= rightZ * signL * inward;
                            vx -= rightX * signL * pushForce * 0.22 * dt;
                            vz -= rightZ * signL * pushForce * 0.22 * dt;
                        }
                        vx += (fwdX * pushForce + pvx * 0.55) * dt;
                        vz += (fwdZ * pushForce + pvz * 0.55) * dt;
                        vy += Math.min(2.2, pushForce * 0.015) * dt;
                    }
                }

                let inZone = false, dist = 0;
                if (!isTwinFork && sucRadSq > 0 && distSq < sucRadSq && playerState.cargo < playerState.maxCargo) {
                    dist = Math.sqrt(distSq) || 0.001;
                    inZone = is4Way || (((-dx) * fwdX + (-dz) * fwdZ) / dist >= minFrontDot) || distSq < colRadSq;
                }

                if (inZone) {
                    if (step === 0 && this.airSpawnBudget >= 1 && Math.random() < 0.08) {
                        this.airSpawnBudget -= 1;
                        this.spawnAirStreak(x, y + 0.15, z);
                    }
                    if (distSq < colRadSq && y < 1.8) {
                        this.active[i] = 0;
                        playerState.cargo++;
                        this.cargoItems.push({ idx: i, value: this.valueArr[i], color: this.colorHexArr[i] });
                        this.remaining--;
                        hudDirty = this.worldDirty = collected = true;
                        this.syncInstanceMatrix(i);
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

                ({ x, y, z, vx, vy, vz } = this.onStepItemPhysics(i, dt, x, y, z, vx, vy, vz, r));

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
                                const cdx = x - this.posX[j], cdy = y - this.posY[j], cdz = z - this.posZ[j];
                                const tDist = r + this.radiusArr[j];
                                const cDistSq = cdx * cdx + cdy * cdy + cdz * cdz;
                                if (cDistSq < tDist * tDist && cDistSq > 0.00001) {
                                    const inv = 1 / Math.sqrt(cDistSq);
                                    const nx3 = cdx * inv, ny3 = cdy * inv, nz3 = cdz * inv;
                                    const ov = (tDist - 1 / inv) * 0.48;
                                    x += nx3 * ov; y += ny3 * ov; z += nz3 * ov;
                                    this.posX[j] -= nx3 * ov; this.posY[j] -= ny3 * ov; this.posZ[j] -= nz3 * ov;

                                    const rvx = vx - this.velX[j], rvy = vy - this.velY[j], rvz = vz - this.velZ[j];
                                    const vNorm = rvx * nx3 + rvy * ny3 + rvz * nz3;
                                    if (vNorm < 0) {
                                        const imp = -0.59 * vNorm;
                                        vx += nx3 * imp; vy += ny3 * imp; vz += nz3 * imp;
                                        this.velX[j] -= nx3 * imp; this.velY[j] -= ny3 * imp; this.velZ[j] -= nz3 * imp;
                                        vx -= (rvx - vNorm * nx3) * 0.12; vz -= (rvz - vNorm * nz3) * 0.12;
                                        this.velX[j] += (rvx - vNorm * nx3) * 0.12; this.velZ[j] += (rvz - vNorm * nz3) * 0.12;
                                    }
                                }
                            }
                            j = this.gridNext[j];
                        }
                    }
                }

                x += vx * dt; y += vy * dt; z += vz * dt;
                if (y < r) {
                    y = r;
                    vy = vy < -1.8 ? -vy * 0.25 : 0;
                    const gf = Math.pow(0.015, dt);
                    vx *= gf; vz *= gf;
                } else {
                    const ad = Math.pow(0.25, dt);
                    vx *= ad; vz *= ad; vy *= Math.pow(0.65, dt);
                }

                if (x < -itemLimit) { x = -itemLimit; vx = Math.abs(vx) * 0.4; }
                if (x > itemLimit) { x = itemLimit; vx = -Math.abs(vx) * 0.4; }
                if (z < -itemLimit) { z = -itemLimit; vz = Math.abs(vz) * 0.4; }
                if (z > itemLimit) { z = itemLimit; vz = -Math.abs(vz) * 0.4; }

                this.rotX[i] += vz * dt * 2.8;
                this.rotZ[i] -= vx * dt * 2.8;
                this.posX[i] = x; this.posY[i] = y; this.posZ[i] = z;
                this.velX[i] = vx; this.velY[i] = vy; this.velZ[i] = vz;
            }

            this.onPlanetPhysicsPostStep(dt, playerState);
        }

        this.vehicle.group.position.copy(playerState.pos);
        this.updateAirStreaks(frameDt, playerState);

        if (collected) playCollectSound(playerState.cargo);
        for (let i = 0; i < count; i++) if (this.active[i]) this.syncInstanceMatrix(i);
        this.instancedItems.instanceMatrix.needsUpdate = true;
        if (hudDirty) this.onHUDChange(false);

        if (this.worldDirty && (this.worldSaveTimer += frameDt) >= 2.0) {
            this.worldSaveTimer = 0;
            this.saveWorldState();
        }
    }
}