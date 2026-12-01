import * as THREE from 'three';
import { playCollectSound, playSellSound } from '../../../core/audio.js';
import { sdk } from '../../../core/sdk.js';
import { SuctionStreaks } from '../../../effects/SuctionStreaks.js';
import { encodeBitset, decodeBitset } from '../../../utils/bitset.js';
import { buildPlanetArena, buildShipBase } from './arenaBuilders.js';
import {
    buildPlannedItemList,
    buildFurrowSpots,
    buildDefaultPiles,
    generateFixedLayoutPos
} from './itemLayout.js';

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
        this._cachedPiles = [];
        this._cachedFurrowSpots = null;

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
        this.suctionStreaks = new SuctionStreaks(this.scene);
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

    setupItems() {
        const count = this.itemConfig.count;
        const mat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            metalness: this.itemConfig.metalness,
            roughness: this.itemConfig.roughness
        });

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

    ensureDefaultLayoutCaches() {
        const limit = this.arenaHalfSize - 1.2;
        if (this.itemConfig.spawnLayout === 'rows') {
            if (!this._cachedFurrowSpots) {
                this._cachedFurrowSpots = buildFurrowSpots(
                    limit,
                    Math.max(2, this.itemConfig.rowCount),
                    this.basePos,
                    this.safeShipDistance
                );
            }
        } else if (!this._cachedPiles.length) {
            this._cachedPiles = buildDefaultPiles(
                this.arenaHalfSize,
                limit,
                this.itemConfig.pileCount,
                this.basePos,
                this.safeShipDistance
            );
        }
    }

    getInitialItemPosition(i) {
        this.ensureDefaultLayoutCaches();
        const limit = this.arenaHalfSize - 1.2;
        const { x, z, yOffset } = generateFixedLayoutPos(
            i,
            this.itemConfig,
            this.arenaHalfSize,
            limit,
            this.basePos,
            this.safeShipDistance,
            this._cachedPiles,
            this._cachedFurrowSpots
        );
        return {
            x,
            y: this.radiusArr[i] + yOffset,
            z
        };
    }

    onAfterItemsRestored(indices) {}

    scatterDropItems(indices) {
        if (!indices?.length) return;

        for (let k = 0; k < indices.length; k++) {
            const idx = indices[k];
            if (idx < 0 || idx >= this.itemConfig.count) continue;
            const pos = this.getInitialItemPosition(idx);
            this.active[idx] = 1;
            this.posX[idx] = pos.x;
            this.posY[idx] = pos.y;
            this.posZ[idx] = pos.z;
            this.velX[idx] = this.velY[idx] = this.velZ[idx] = 0;
            this.syncInstanceMatrix(idx);
        }

        this.onAfterItemsRestored(indices);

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

    spawnItems(forceFresh = false) {
        const count = this.itemConfig.count;
        const tmpColor = new THREE.Color();
        const plannedItems = buildPlannedItemList(count, this.itemConfig.types, this.itemConfig.targetTotalValue);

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

        this.ensureDefaultLayoutCaches();

        let activeCount = 0;

        for (let i = 0; i < count; i++) {
            const type = plannedItems[i];
            this.valueArr[i] = type.value;
            this.colorHexArr[i] = type.color;
            tmpColor.setHex(type.color);
            this.instancedItems.setColorAt(i, tmpColor);

            const s = 0.85 + ((i * 13) % 25) / 100;
            this.scaleX[i] = s;
            this.scaleY[i] = s * 0.9;
            this.scaleZ[i] = s;
            this.radiusArr[i] = 0.27 * s;

            const pos = this.getInitialItemPosition(i);
            this.posX[i] = pos.x;
            this.posY[i] = pos.y;
            this.posZ[i] = pos.z;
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
        this.sellAccumulator = this.sellInitialCargo = 0;
        this.suctionStreaks?.reset();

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
                        this.spawnFlyingItem(
                            new THREE.Vector3(backX + (Math.random() - 0.5) * 0.6, 0.9 + Math.random() * 0.4, backZ + (Math.random() - 0.5) * 0.6),
                            item.color,
                            item.value,
                            1.0
                        );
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
        const forkFrontDist = 1.1 + 0.78 * lScale;
        const forkMinDist = 1.1 + 0.36 * lScale;
        const forkMaxY = 1.35 * (1 + (wScale - 1) * 0.25);

        this.suctionStreaks.addBudget(frameDt);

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
                    if (step === 0) {
                        this.suctionStreaks.trySpawn(x, y + 0.15, z);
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
        this.suctionStreaks.update(frameDt, playerState);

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