import * as THREE from 'three';
import {
    playCollectSound,
    playSellSound,
    playDoubleSwordSlashSound,
    playBazookaShotSound,
    playBazookaExplosionSound
} from '../../../core/audio.js';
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
        this.useSleepOptimization = Boolean(config.useSleepOptimization);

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

        this.bazookaCooldown = 0;
        this.bazookaRockets = [];
        this.bazookaExplosions = [];
        this.bazookaTrails = [];
        this.rocketBodyGeo = new THREE.CylinderGeometry(0.13, 0.15, 0.85, 10);
        this.rocketBodyGeo.rotateX(Math.PI / 2);
        this.rocketHeadGeo = new THREE.ConeGeometry(0.18, 0.36, 10);
        this.rocketHeadGeo.rotateX(-Math.PI / 2);
        this.rocketFlameGeo = new THREE.ConeGeometry(0.16, 0.52, 10);
        this.rocketFlameGeo.rotateX(Math.PI / 2);
        this.trailPuffGeo = new THREE.SphereGeometry(0.22, 8, 6);
        this.targetReticleGeo = new THREE.RingGeometry(0.68, 1.0, 32);
        this.targetReticleGeo.rotateX(-Math.PI / 2);
        this.explosionSphereGeo = new THREE.SphereGeometry(1, 22, 16);
        this.explosionFlashGeo = new THREE.SphereGeometry(1, 16, 12);
        this.explosionRingGeo = new THREE.RingGeometry(0.68, 1.0, 44);
        this.explosionRingGeo.rotateX(-Math.PI / 2);
        this.explosionOuterRingGeo = new THREE.RingGeometry(0.84, 1.0, 44);
        this.explosionOuterRingGeo.rotateX(-Math.PI / 2);
        this.explosionDebrisGeo = new THREE.DodecahedronGeometry(0.24, 0);

        this.swordCooldown = 0;
        this.swordBurstTimer = 0;
        this.swordSlashes = [];
        this.swordAoEWaves = [];
        this.slashLineGeo = new THREE.PlaneGeometry(1.15, 0.14);
        this.slashHalfGeo = new THREE.BoxGeometry(0.18, 0.28, 0.28);
        this.swordWaveRingGeo = new THREE.RingGeometry(0.84, 1.0, 48);
        this.swordWaveRingGeo.rotateX(-Math.PI / 2);
        this.swordWaveArcGeo = new THREE.RingGeometry(0.32, 0.96, 40, 1, 0, Math.PI * 0.75);
        this.swordWaveArcGeo.rotateX(-Math.PI / 2);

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
        this.itemAwake = this.useSleepOptimization ? new Uint8Array(count) : null;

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

    wakeItemsInRadius(x, z, radius) {
        if (!this.itemAwake) return;
        const radSq = radius * radius;
        for (let i = 0; i < this.itemConfig.count; i++) {
            if (!this.active[i]) {
                this.itemAwake[i] = 0;
                continue;
            }
            const dx = this.posX[i] - x;
            const dz = this.posZ[i] - z;
            if (dx * dx + dz * dz <= radSq) {
                this.itemAwake[i] = 1;
            }
        }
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

    onAfterItemsSpawned() {}
    onAfterItemsRestored(indices) {}

    scatterDropItems(indices) {
        if (!indices?.length) return;

        for (let k = 0; k < indices.length; k++) {
            const idx = indices[k];
            if (idx < 0 || idx >= this.itemConfig.count) continue;
            const pos = this.getInitialItemPosition(idx);
            this.active[idx] = 1;
            if (this.itemAwake) this.itemAwake[idx] = 0;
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
            if (this.itemAwake) this.itemAwake[i] = 0;
            if (isActive) activeCount++;
            this.syncInstanceMatrix(i);
        }

        this.remaining = activeCount;
        this.worldClearedTriggered = activeCount === 0 && savedCargoIndices.length === 0;
        this.onAfterItemsSpawned();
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

    clearBazookaEffects() {
        this.bazookaCooldown = 0;
        for (const r of this.bazookaRockets) {
            this.scene.remove(r.group);
            r.bodyMat.dispose();
            r.headMat.dispose();
            r.flameMat.dispose();
            if (r.reticle) {
                this.scene.remove(r.reticle);
                r.reticleMat.dispose();
            }
        }
        this.bazookaRockets = [];

        for (const p of this.bazookaTrails) {
            this.scene.remove(p.mesh);
            p.mat.dispose();
        }
        this.bazookaTrails = [];

        for (const e of this.bazookaExplosions) {
            this.scene.remove(e.group);
            e.sphereMat.dispose();
            e.flashMat.dispose();
            e.ringMat.dispose();
            e.outerRingMat.dispose();
            e.debrisMat.dispose();
        }
        this.bazookaExplosions = [];
    }

    getBazookaController() {
        if (this.vehicle?.group?.userData?.bazooka) {
            return this.vehicle.group.userData.bazooka;
        }
        let found = null;
        this.vehicle?.group?.traverse((child) => {
            if (!found && child.userData?.bazooka) {
                found = child.userData.bazooka;
            }
        });
        return found;
    }

    spawnBazookaTrailPuff(pos, color = 0xfdba74, startScale = 0.7, endScale = 2.2, duration = 0.32, startOpacity = 0.72) {
        if (this.bazookaTrails.length >= 65) return;

        const mat = new THREE.MeshBasicMaterial({
            color,
            transparent: true,
            opacity: startOpacity,
            depthWrite: false
        });
        const mesh = new THREE.Mesh(this.trailPuffGeo, mat);
        mesh.position.copy(pos);
        mesh.scale.setScalar(startScale);
        this.scene.add(mesh);

        this.bazookaTrails.push({
            mesh,
            mat,
            startScale,
            endScale,
            startOpacity,
            vy: 0.7 + Math.random() * 0.9,
            elapsed: 0,
            duration
        });
    }

    clearSwordEffects() {
        this.swordCooldown = 0;
        this.swordBurstTimer = 0;
        for (const s of this.swordSlashes) {
            this.scene.remove(s.group);
            s.slashMat.dispose();
            s.halfMat.dispose();
        }
        this.swordSlashes = [];

        for (const w of this.swordAoEWaves) {
            this.scene.remove(w.group);
            w.ringMat.dispose();
            w.arcMat.dispose();
        }
        this.swordAoEWaves = [];
    }

    spawnSwordAoEWave(originPos, maxRadius, baseRotation = 0) {
        const group = new THREE.Group();
        group.position.set(originPos.x, 0.36, originPos.z);

        const ringMat = new THREE.MeshBasicMaterial({
            color: 0x34d399,
            transparent: true,
            opacity: 0.92,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        const ring = new THREE.Mesh(this.swordWaveRingGeo, ringMat);

        const arcMat = new THREE.MeshBasicMaterial({
            color: 0xa7f3d0,
            transparent: true,
            opacity: 0.52,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        const arcA = new THREE.Mesh(this.swordWaveArcGeo, arcMat);
        const arcB = new THREE.Mesh(this.swordWaveArcGeo, arcMat);
        arcA.position.y = 0.04;
        arcB.position.y = 0.06;
        arcA.rotation.y = baseRotation;
        arcB.rotation.y = baseRotation + Math.PI;

        group.add(ring, arcA, arcB);
        this.scene.add(group);

        this.swordAoEWaves.push({
            group,
            ring,
            arcA,
            arcB,
            ringMat,
            arcMat,
            maxRadius,
            elapsed: 0,
            duration: 0.34
        });
    }

    spawnSwordSlash(x, y, z, colorHex, scale = 1) {
        if (this.swordSlashes.length >= 28) return;

        const group = new THREE.Group();
        group.position.set(x, Math.max(0.32, y), z);

        const slashMat = new THREE.MeshBasicMaterial({
            color: 0x34d399,
            transparent: true,
            opacity: 0.95,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        const slashLine = new THREE.Mesh(this.slashLineGeo, slashMat);
        slashLine.rotation.set(-Math.PI / 3, Math.random() * Math.PI, (Math.random() - 0.5) * 0.9);
        group.add(slashLine);

        const halfMat = this.flyMat.clone();
        halfMat.color.setHex(colorHex);
        halfMat.transparent = true;
        halfMat.opacity = 1.0;

        const halfA = new THREE.Mesh(this.slashHalfGeo, halfMat);
        const halfB = new THREE.Mesh(this.slashHalfGeo, halfMat);
        halfA.scale.setScalar(scale);
        halfB.scale.setScalar(scale);
        group.add(halfA, halfB);

        this.scene.add(group);

        const angle = Math.random() * Math.PI * 2;
        this.swordSlashes.push({
            group,
            slashLine,
            halfA,
            halfB,
            slashMat,
            halfMat,
            dirX: Math.cos(angle),
            dirZ: Math.sin(angle),
            elapsed: 0,
            duration: 0.24
        });
    }

    getDoubleSwordController() {
        if (this.vehicle?.group?.userData?.doubleSword) {
            return this.vehicle.group.userData.doubleSword;
        }
        let found = null;
        this.vehicle?.group?.traverse((child) => {
            if (!found && child.userData?.doubleSword) {
                found = child.userData.doubleSword;
            }
        });
        return found;
    }

    updateDoubleSword(frameDt, playerState) {
        for (let i = this.swordAoEWaves.length - 1; i >= 0; i--) {
            const w = this.swordAoEWaves[i];
            w.elapsed += frameDt;
            const t = Math.min(1, w.elapsed / w.duration);
            const easeOut = 1 - Math.pow(1 - t, 3);
            const curRadius = Math.max(0.4, w.maxRadius * easeOut);

            w.ring.scale.setScalar(curRadius);
            w.arcA.scale.setScalar(curRadius * 0.96);
            w.arcB.scale.setScalar(curRadius * 0.96);
            w.arcA.rotation.y += frameDt * 13;
            w.arcB.rotation.y += frameDt * 13;
            w.ringMat.opacity = 0.92 * (1 - t);
            w.arcMat.opacity = 0.52 * (1 - t);

            if (t >= 1) {
                this.scene.remove(w.group);
                w.ringMat.dispose();
                w.arcMat.dispose();
                this.swordAoEWaves.splice(i, 1);
            }
        }

        for (let i = this.swordSlashes.length - 1; i >= 0; i--) {
            const s = this.swordSlashes[i];
            s.elapsed += frameDt;
            const t = Math.min(1, s.elapsed / s.duration);
            const easeOut = 1 - Math.pow(1 - t, 2);

            s.slashLine.scale.set(1 + easeOut * 0.65, 1 - t * 0.6, 1);
            s.slashMat.opacity = 0.95 * (1 - t);

            const splitOffset = Math.sin(t * Math.PI) * 0.52;
            s.halfA.position.set(s.dirX * splitOffset, 0.25 * t, s.dirZ * splitOffset);
            s.halfB.position.set(-s.dirX * splitOffset, 0.25 * t, -s.dirZ * splitOffset);
            s.halfA.rotation.set(t * 7, t * 5, 0);
            s.halfB.rotation.set(-t * 7, -t * 5, 0);

            s.group.position.lerp(
                new THREE.Vector3(playerState.pos.x, 0.85, playerState.pos.z),
                t * t * 0.58
            );
            const shrink = Math.max(0.05, 1 - t * 0.75);
            s.halfA.scale.setScalar(shrink);
            s.halfB.scale.setScalar(shrink);
            s.halfMat.opacity = 1 - t * 0.85;

            if (t >= 1) {
                this.scene.remove(s.group);
                s.slashMat.dispose();
                s.halfMat.dispose();
                this.swordSlashes.splice(i, 1);
            }
        }

        this.swordCooldown = Math.max(0, this.swordCooldown - frameDt);
        this.swordBurstTimer = Math.max(0, this.swordBurstTimer - frameDt);

        const ds = this.getDoubleSwordController();
        if (playerState.equippedTool !== 'double_sword') return;

        const count = this.itemConfig.count;
        const swordRange = playerState.swordRange || 9.5;
        const swordRangeSq = swordRange * swordRange;
        const baseRadSq = this.baseRadius * this.baseRadius;
        const availableSpace = Math.max(0, playerState.maxCargo - playerState.cargo);

        const candidates = [];
        if (availableSpace > 0) {
            for (let i = 0; i < count; i++) {
                if (!this.active[i]) continue;
                const ix = this.posX[i];
                const iz = this.posZ[i];

                const bdx = ix - this.basePos.x;
                const bdz = iz - this.basePos.z;
                if (bdx * bdx + bdz * bdz < baseRadSq) continue;

                const dx = ix - playerState.pos.x;
                const dz = iz - playerState.pos.z;
                const distSq = dx * dx + dz * dz;
                if (distSq <= swordRangeSq && this.posY[i] < 6.0) {
                    candidates.push({ idx: i, distSq });
                }
            }
        }

        const hasTargets = candidates.length > 0;

        if (hasTargets && this.swordCooldown <= 0) {
            if (candidates.length > availableSpace) {
                candidates.sort((a, b) => a.distSq - b.distSq);
            }

            const cutCount = Math.min(candidates.length, availableSpace);
            const visualStep = Math.max(1, Math.ceil(cutCount / 22));

            for (let k = 0; k < cutCount; k++) {
                const idx = candidates[k].idx;
                if (!this.active[idx]) continue;

                const ix = this.posX[idx];
                const iy = this.posY[idx];
                const iz = this.posZ[idx];
                const colorHex = this.colorHexArr[idx];
                const scale = this.scaleX[idx];

                this.active[idx] = 0;
                if (this.itemAwake) {
                    this.itemAwake[idx] = 0;
                }
                playerState.cargo++;
                this.cargoItems.push({
                    idx,
                    value: this.valueArr[idx],
                    color: colorHex
                });
                this.remaining--;
                this.syncInstanceMatrix(idx);

                if (k % visualStep === 0) {
                    this.spawnSwordSlash(ix, iy, iz, colorHex, scale);
                }
            }

            this.spawnSwordAoEWave(playerState.pos, swordRange, playerState.rotation);
            playDoubleSwordSlashSound();

            this.swordBurstTimer = 0.34;
            this.swordCooldown = Math.max(0.25, playerState.swordInterval || 1.15);
            this.worldDirty = true;
            this.instancedItems.instanceMatrix.needsUpdate = true;
            this.onHUDChange(false);
        }

        if (ds) {
            const burstRatio = Math.min(1, this.swordBurstTimer / 0.34);
            const targetSpin = burstRatio > 0 ? 34 * burstRatio : hasTargets ? 7.5 : 0;
            ds.spinSpeed = THREE.MathUtils.lerp(ds.spinSpeed, targetSpin, Math.min(1, 18 * frameDt));

            if (ds.spinSpeed > 0.25) {
                ds.spinAngle = (ds.spinAngle + ds.spinSpeed * frameDt) % (Math.PI * 2);
                ds.leftPivot.rotation.x = ds.spinAngle;
                ds.rightPivot.rotation.x = ds.spinAngle;

                const discOpacity = Math.min(0.55, (ds.spinSpeed / 30) * 0.55);
                ds.leftSlashDisc.visible = discOpacity > 0.04;
                ds.rightSlashDisc.visible = discOpacity > 0.04;
                ds.leftSlashDisc.material.opacity = discOpacity;
                ds.rightSlashDisc.material.opacity = discOpacity;
            } else {
                ds.spinAngle = 0;
                ds.leftPivot.rotation.x = THREE.MathUtils.lerp(ds.leftPivot.rotation.x, 0, Math.min(1, 12 * frameDt));
                ds.rightPivot.rotation.x = THREE.MathUtils.lerp(ds.rightPivot.rotation.x, 0, Math.min(1, 12 * frameDt));
                ds.leftSlashDisc.visible = false;
                ds.rightSlashDisc.visible = false;
            }
        }
    }

    spawnBazookaRocket(origin, targetPos, explosionRadius) {
        const group = new THREE.Group();
        group.position.copy(origin);
        group.lookAt(targetPos);

        const bodyMat = new THREE.MeshStandardMaterial({
            color: 0x334155,
            metalness: 0.72,
            roughness: 0.25
        });
        const headMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
        const flameMat = new THREE.MeshBasicMaterial({
            color: 0xfacc15,
            transparent: true,
            opacity: 0.95
        });

        const body = new THREE.Mesh(this.rocketBodyGeo, bodyMat);
        const head = new THREE.Mesh(this.rocketHeadGeo, headMat);
        head.position.z = -0.58;

        const flame = new THREE.Mesh(this.rocketFlameGeo, flameMat);
        flame.position.z = 0.65;

        group.add(body, head, flame);
        this.scene.add(group);

        const reticleMat = new THREE.MeshBasicMaterial({
            color: 0xf97316,
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        const reticle = new THREE.Mesh(this.targetReticleGeo, reticleMat);
        reticle.position.set(targetPos.x, 0.1, targetPos.z);
        reticle.scale.setScalar(explosionRadius * 0.42);
        this.scene.add(reticle);

        this.spawnBazookaTrailPuff(origin, 0xfef08a, 1.35, 3.1, 0.22, 0.95);
        this.spawnBazookaTrailPuff(origin, 0xe2e8f0, 0.95, 2.7, 0.36, 0.55);

        const bazookaCtrl = this.getBazookaController();
        if (bazookaCtrl) {
            bazookaCtrl.recoilOffset = 0.38;
        }

        const totalDist = Math.max(0.5, Math.hypot(targetPos.x - origin.x, targetPos.z - origin.z));
        const arcHeight = Math.min(3.4, Math.max(0.65, totalDist * 0.13));

        this.bazookaRockets.push({
            group,
            flame,
            bodyMat,
            headMat,
            flameMat,
            reticle,
            reticleMat,
            startPos: origin.clone(),
            targetPos: targetPos.clone(),
            arcHeight,
            speed: 46,
            traveled: 0,
            maxDist: totalDist,
            trailTimer: 0,
            pulseTime: 0,
            explosionRadius
        });
        playBazookaShotSound();
    }

    detonateBazooka(impactPos, explosionRadius, playerState) {
        const count = this.itemConfig.count;
        const effectiveRadius = explosionRadius * 1.18;
        const expRadSq = effectiveRadius * effectiveRadius;
        const outerRadius = effectiveRadius * 1.55;
        const outerRadSq = outerRadius * outerRadius;
        const baseRadSq = this.baseRadius * this.baseRadius;
        let collectedCount = 0;
        let matrixDirty = false;

        this.wakeItemsInRadius(impactPos.x, impactPos.z, outerRadius + 1.5);

        for (let i = 0; i < count; i++) {
            if (!this.active[i]) continue;
            const ix = this.posX[i];
            const iy = this.posY[i];
            const iz = this.posZ[i];

            const bdx = ix - this.basePos.x;
            const bdz = iz - this.basePos.z;
            if (bdx * bdx + bdz * bdz < baseRadSq) continue;

            const dx = ix - impactPos.x;
            const dz = iz - impactPos.z;
            const distSq = dx * dx + dz * dz;

            if (distSq <= outerRadSq && iy < 6.5) {
                if (distSq <= expRadSq && playerState.cargo < playerState.maxCargo) {
                    this.active[i] = 0;
                    if (this.itemAwake) this.itemAwake[i] = 0;
                    playerState.cargo++;
                    this.cargoItems.push({
                        idx: i,
                        value: this.valueArr[i],
                        color: this.colorHexArr[i]
                    });
                    this.remaining--;
                    collectedCount++;
                    matrixDirty = true;
                    this.syncInstanceMatrix(i);
                } else {
                    const dist = Math.sqrt(distSq) || 0.001;
                    const nx = dx / dist;
                    const nz = dz / dist;
                    const rimFactor = Math.max(0.28, 1 - Math.max(0, dist - effectiveRadius * 0.6) / (outerRadius - effectiveRadius * 0.6));

                    this.velX[i] += nx * (17 * rimFactor + 4.5);
                    this.velY[i] = Math.max(this.velY[i], 7.8 + 5.8 * rimFactor);
                    this.velZ[i] += nz * (17 * rimFactor + 4.5);
                    this.posY[i] = Math.max(this.posY[i] + 0.12, this.radiusArr[i] + 0.12);
                    matrixDirty = true;
                }
            }
        }

        if (collectedCount > 0) {
            this.worldDirty = true;
            playCollectSound(playerState.cargo);
            this.onHUDChange(false);
        }
        if (matrixDirty) {
            this.instancedItems.instanceMatrix.needsUpdate = true;
        }

        const group = new THREE.Group();
        group.position.set(impactPos.x, Math.max(0.4, impactPos.y), impactPos.z);

        const flashMat = new THREE.MeshBasicMaterial({
            color: 0xfef9c3,
            transparent: true,
            opacity: 0.96,
            depthWrite: false
        });
        const flashSphere = new THREE.Mesh(this.explosionFlashGeo, flashMat);

        const sphereMat = new THREE.MeshBasicMaterial({
            color: 0xf97316,
            transparent: true,
            opacity: 0.86,
            depthWrite: false
        });
        const sphere = new THREE.Mesh(this.explosionSphereGeo, sphereMat);

        const ringMat = new THREE.MeshBasicMaterial({
            color: 0xfacc15,
            transparent: true,
            opacity: 0.96,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        const ring = new THREE.Mesh(this.explosionRingGeo, ringMat);
        ring.position.y = -group.position.y + 0.09;

        const outerRingMat = new THREE.MeshBasicMaterial({
            color: 0xef4444,
            transparent: true,
            opacity: 0.82,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        const outerRing = new THREE.Mesh(this.explosionOuterRingGeo, outerRingMat);
        outerRing.position.y = -group.position.y + 0.12;

        const debrisMat = new THREE.MeshBasicMaterial({
            color: 0xfbbf24,
            transparent: true,
            opacity: 0.95
        });
        const debris = [];
        const debrisCount = 16;
        for (let d = 0; d < debrisCount; d++) {
            const mesh = new THREE.Mesh(this.explosionDebrisGeo, debrisMat);
            const angle = (d / debrisCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
            const speed = effectiveRadius * (1.35 + Math.random() * 1.15);
            const scale = 0.75 + Math.random() * 0.9;
            mesh.scale.setScalar(scale);
            group.add(mesh);
            debris.push({
                mesh,
                vx: Math.cos(angle) * speed,
                vy: 9 + Math.random() * 9,
                vz: Math.sin(angle) * speed,
                rx: (Math.random() - 0.5) * 18,
                rz: (Math.random() - 0.5) * 18
            });
        }

        group.add(sphere, flashSphere, ring, outerRing);
        this.scene.add(group);

        this.bazookaExplosions.push({
            group,
            sphere,
            flashSphere,
            ring,
            outerRing,
            sphereMat,
            flashMat,
            ringMat,
            outerRingMat,
            debris,
            debrisMat,
            groundOffsetY: -group.position.y + 0.15,
            maxRadius: effectiveRadius,
            outerMaxRadius: outerRadius,
            elapsed: 0,
            duration: 0.58
        });

        playBazookaExplosionSound();
    }

    updateBazooka(frameDt, playerState) {
        const count = this.itemConfig.count;

        const bazookaCtrl = this.getBazookaController();
        if (bazookaCtrl && bazookaCtrl.recoilOffset > 0.001) {
            bazookaCtrl.recoilOffset = THREE.MathUtils.lerp(bazookaCtrl.recoilOffset, 0, Math.min(1, 14 * frameDt));
            bazookaCtrl.barrelGroup.position.z = bazookaCtrl.recoilOffset;
        }

        for (let i = this.bazookaTrails.length - 1; i >= 0; i--) {
            const p = this.bazookaTrails[i];
            p.elapsed += frameDt;
            const t = Math.min(1, p.elapsed / p.duration);
            p.mesh.position.y += p.vy * frameDt;
            p.mesh.scale.setScalar(THREE.MathUtils.lerp(p.startScale, p.endScale, t));
            p.mat.opacity = p.startOpacity * (1 - t);

            if (t >= 1) {
                this.scene.remove(p.mesh);
                p.mat.dispose();
                this.bazookaTrails.splice(i, 1);
            }
        }

        for (let i = this.bazookaRockets.length - 1; i >= 0; i--) {
            const r = this.bazookaRockets[i];
            const step = r.speed * frameDt;
            r.traveled += step;
            r.pulseTime += frameDt;

            const progress = Math.min(1, r.traveled / r.maxDist);
            const curX = THREE.MathUtils.lerp(r.startPos.x, r.targetPos.x, progress);
            const curZ = THREE.MathUtils.lerp(r.startPos.z, r.targetPos.z, progress);
            const baseY = THREE.MathUtils.lerp(r.startPos.y, r.targetPos.y, progress);
            const curY = baseY + Math.sin(progress * Math.PI) * r.arcHeight;

            const nextProg = Math.min(1, (r.traveled + 0.5) / r.maxDist);
            const nextX = THREE.MathUtils.lerp(r.startPos.x, r.targetPos.x, nextProg);
            const nextZ = THREE.MathUtils.lerp(r.startPos.z, r.targetPos.z, nextProg);
            const nextY = THREE.MathUtils.lerp(r.startPos.y, r.targetPos.y, nextProg) + Math.sin(nextProg * Math.PI) * r.arcHeight;

            r.group.position.set(curX, curY, curZ);
            if (nextProg > progress) {
                r.group.lookAt(nextX, nextY, nextZ);
            }

            const flamePulse = 0.85 + Math.sin(r.pulseTime * 55) * 0.25;
            r.flame.scale.set(1, 1, flamePulse);

            if (r.reticle) {
                const retPulse = 0.88 + Math.sin(r.pulseTime * 22) * 0.14;
                r.reticle.scale.setScalar(r.explosionRadius * 0.45 * retPulse);
                r.reticleMat.opacity = 0.45 + progress * 0.45;
            }

            r.trailTimer += frameDt;
            if (r.trailTimer >= 0.025) {
                r.trailTimer = 0;
                this.spawnBazookaTrailPuff(r.group.position, 0xfb923c, 0.55, 1.55, 0.22, 0.78);
                this.spawnBazookaTrailPuff(r.group.position, 0xcbd5e1, 0.65, 2.1, 0.38, 0.42);
            }

            let hit = progress >= 1 || curY <= 0.25;
            if (!hit && progress > 0.35) {
                for (let j = 0; j < count; j++) {
                    if (!this.active[j]) continue;
                    const dx = this.posX[j] - curX;
                    const dz = this.posZ[j] - curZ;
                    const hitRad = this.radiusArr[j] + 0.48;
                    if (dx * dx + dz * dz <= hitRad * hitRad && Math.abs(this.posY[j] - curY) < 1.1) {
                        hit = true;
                        break;
                    }
                }
            }

            if (hit) {
                const impactPos = r.group.position.clone();
                this.scene.remove(r.group);
                r.bodyMat.dispose();
                r.headMat.dispose();
                r.flameMat.dispose();
                if (r.reticle) {
                    this.scene.remove(r.reticle);
                    r.reticleMat.dispose();
                }
                this.bazookaRockets.splice(i, 1);
                this.detonateBazooka(impactPos, r.explosionRadius, playerState);
            }
        }

        for (let i = this.bazookaExplosions.length - 1; i >= 0; i--) {
            const e = this.bazookaExplosions[i];
            e.elapsed += frameDt;
            const t = Math.min(1, e.elapsed / e.duration);
            const easeOut = 1 - Math.pow(1 - t, 3);
            const flashT = Math.min(1, t * 2.6);
            const curRadius = Math.max(0.3, e.maxRadius * easeOut);
            const curOuterRadius = Math.max(0.45, e.outerMaxRadius * (1 - Math.pow(1 - t, 2)));

            e.sphere.scale.setScalar(curRadius * 0.82);
            e.flashSphere.scale.setScalar(Math.max(0.2, e.maxRadius * 0.62 * (1 - Math.pow(1 - flashT, 2))));
            e.ring.scale.setScalar(curRadius);
            e.outerRing.scale.setScalar(curOuterRadius);

            e.sphereMat.opacity = 0.86 * (1 - t);
            e.flashMat.opacity = 0.96 * Math.max(0, 1 - flashT);
            e.ringMat.opacity = 0.96 * (1 - t);
            e.outerRingMat.opacity = 0.82 * (1 - t);
            e.debrisMat.opacity = 0.95 * (1 - t * t);

            for (let d = 0; d < e.debris.length; d++) {
                const p = e.debris[d];
                p.vy -= 26 * frameDt;
                p.mesh.position.x += p.vx * frameDt;
                p.mesh.position.y += p.vy * frameDt;
                p.mesh.position.z += p.vz * frameDt;
                p.mesh.rotation.x += p.rx * frameDt;
                p.mesh.rotation.z += p.rz * frameDt;
                if (p.mesh.position.y < e.groundOffsetY) {
                    p.mesh.position.y = e.groundOffsetY;
                    p.vy = Math.abs(p.vy) * 0.35;
                    p.vx *= 0.7;
                    p.vz *= 0.7;
                }
            }

            if (t >= 1) {
                this.scene.remove(e.group);
                e.sphereMat.dispose();
                e.flashMat.dispose();
                e.ringMat.dispose();
                e.outerRingMat.dispose();
                e.debrisMat.dispose();
                this.bazookaExplosions.splice(i, 1);
            }
        }

        if (playerState.equippedTool !== 'bazooka') return;
        this.bazookaCooldown = Math.max(0, this.bazookaCooldown - frameDt);

        if (this.bazookaCooldown > 0 || playerState.cargo >= playerState.maxCargo) return;

        const range = playerState.bazookaRange || 20;
        const rangeSq = range * range;
        const expRadius = playerState.bazookaExplosionRadius || 8.5;
        const clusterRadSq = (expRadius * 0.9) * (expRadius * 0.9);
        const baseRadSq = this.baseRadius * this.baseRadius;
        const fwdX = -Math.sin(playerState.rotation);
        const fwdZ = -Math.cos(playerState.rotation);
        const minConeDot = Math.cos((Math.PI * 0.48) * 0.5);

        const candidates = [];
        for (let i = 0; i < count; i++) {
            if (!this.active[i]) continue;
            const ix = this.posX[i];
            const iz = this.posZ[i];

            const bdx = ix - this.basePos.x;
            const bdz = iz - this.basePos.z;
            if (bdx * bdx + bdz * bdz < baseRadSq) continue;

            const dx = ix - playerState.pos.x;
            const dz = iz - playerState.pos.z;
            const distSq = dx * dx + dz * dz;
            if (distSq < 1.5 || distSq > rangeSq) continue;

            const dist = Math.sqrt(distSq);
            const dot = (dx * fwdX + dz * fwdZ) / dist;
            if (dot >= minConeDot) {
                candidates.push({ idx: i, distSq, dot });
            }
        }

        if (candidates.length > 0) {
            let bestIdx = candidates[0].idx;
            let bestScore = -1;
            const sampleStep = Math.max(1, Math.floor(candidates.length / 45));
            const neighborStep = Math.max(1, Math.floor(candidates.length / 160));

            for (let s = 0; s < candidates.length; s += sampleStep) {
                const cand = candidates[s];
                const cx = this.posX[cand.idx];
                const cz = this.posZ[cand.idx];
                let neighbors = 0;

                for (let n = 0; n < candidates.length; n += neighborStep) {
                    const nIdx = candidates[n].idx;
                    const ndx = this.posX[nIdx] - cx;
                    const ndz = this.posZ[nIdx] - cz;
                    if (ndx * ndx + ndz * ndz <= clusterRadSq) {
                        neighbors++;
                    }
                }

                const score = neighbors * neighborStep + cand.dot * 1.5;
                if (score > bestScore) {
                    bestScore = score;
                    bestIdx = cand.idx;
                }
            }

            const muzzle = new THREE.Vector3(
                playerState.pos.x + fwdX * 1.75,
                0.98,
                playerState.pos.z + fwdZ * 1.75
            );
            const target = new THREE.Vector3(
                this.posX[bestIdx],
                Math.max(0.3, this.posY[bestIdx]),
                this.posZ[bestIdx]
            );

            playerState.vel.x -= fwdX * 2.2;
            playerState.vel.z -= fwdZ * 2.2;

            this.spawnBazookaRocket(muzzle, target, expRadius);
            this.bazookaCooldown = 1 / Math.max(0.1, playerState.bazookaFireRate || 1.14);
        }
    }

    enter(playerState) {
        playerState.cargo = 0;
        this.cargoItems = [];
        this.sellAccumulator = this.sellInitialCargo = 0;
        this.suctionStreaks?.reset();
        this.clearBazookaEffects();
        this.clearSwordEffects();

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
        this.updateBazooka(frameDt, playerState);
        this.updateDoubleSword(frameDt, playerState);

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

        const useSleep = Boolean(this.useSleepOptimization && this.itemAwake);
        const activeZoneR = Math.max(
            playerState.suctionRadius || 0,
            forkFrontDist + 4,
            playerState.swordRange || 0,
            playerState.bazookaRange || 0,
            14
        );
        const activeZoneRSq = activeZoneR * activeZoneR;

        this.suctionStreaks.addBudget(frameDt);

        let hudDirty = false;
        let collected = false;
        let matricesDirty = false;

        for (let step = 0; step < subSteps; step++) {
            this.gridHead.fill(-1);
            for (let i = 0; i < count; i++) {
                if (!this.active[i]) continue;
                if (useSleep && !this.itemAwake[i]) {
                    const dx = px - this.posX[i];
                    const dz = pz - this.posZ[i];
                    if (dx * dx + dz * dz > activeZoneRSq) continue;
                }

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
                let x = this.posX[i], z = this.posZ[i];
                const dx = px - x, dz = pz - z;
                const distSq = dx * dx + dz * dz;

                if (useSleep && !this.itemAwake[i] && distSq > activeZoneRSq) continue;

                let y = this.posY[i];
                let vx = this.velX[i], vy = this.velY[i], vz = this.velZ[i];
                const r = this.radiusArr[i];

                if (Math.hypot(x - this.basePos.x, z - this.basePos.z) < this.baseRadius) {
                    this.active[i] = 0;
                    if (useSleep) this.itemAwake[i] = 0;
                    this.remaining--;
                    hudDirty = this.worldDirty = matricesDirty = true;
                    this.syncInstanceMatrix(i);
                    this.spawnFlyingItem(new THREE.Vector3(x, y, z), this.colorHexArr[i], this.valueArr[i], this.scaleX[i]);
                    continue;
                }

                const minPD = playerState.bodyRadius + r;
                if (distSq < minPD * minPD && y < 1.6) {
                    if (useSleep) this.itemAwake[i] = 1;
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

                if (isTwinFork && y < forkMaxY && (!useSleep || distSq < (forkFrontDist + 3) ** 2)) {
                    const relX = -dx;
                    const relZ = -dz;
                    const along = relX * fwdX + relZ * fwdZ;
                    const lat = relX * rightX + relZ * rightZ;
                    const absLat = Math.abs(lat);

                    if (along >= forkMinDist - r && along <= forkFrontDist + r && absLat <= forkHalfW + r) {
                        if (useSleep) this.itemAwake[i] = 1;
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
                    if (useSleep) this.itemAwake[i] = 1;
                    if (step === 0) {
                        this.suctionStreaks.trySpawn(x, y + 0.15, z);
                    }
                    if (distSq < colRadSq && y < 1.8) {
                        this.active[i] = 0;
                        if (useSleep) this.itemAwake[i] = 0;
                        playerState.cargo++;
                        this.cargoItems.push({ idx: i, value: this.valueArr[i], color: this.colorHexArr[i] });
                        this.remaining--;
                        hudDirty = this.worldDirty = collected = matricesDirty = true;
                        this.syncInstanceMatrix(i);
                        continue;
                    }
                    const factor = 1 - dist / playerState.suctionRadius;
                    const pull = factor * factor * playerState.suctionForce;
                    vx += (dx / dist) * pull * dt;
                    vz += (dz / dist) * pull * dt;
                    vy += (1.1 - y) * 16 * factor * dt;
                } else if (!useSleep || this.itemAwake[i]) {
                    vy -= 30 * dt;
                }

                if (useSleep && !this.itemAwake[i]) continue;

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
                                    if (useSleep) this.itemAwake[j] = 1;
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
                                        if (!useSleep) {
                                            vx -= (rvx - vNorm * nx3) * 0.12; vz -= (rvz - vNorm * nz3) * 0.12;
                                            this.velX[j] += (rvx - vNorm * nx3) * 0.12; this.velZ[j] += (rvz - vNorm * nz3) * 0.12;
                                        }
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

                if (useSleep && step === subSteps - 1) {
                    this.syncInstanceMatrix(i);
                    matricesDirty = true;
                    if (y <= r + 0.001 && Math.abs(vx) + Math.abs(vz) < 0.02 && distSq > activeZoneRSq) {
                        this.velX[i] = this.velY[i] = this.velZ[i] = 0;
                        this.itemAwake[i] = 0;
                    }
                }
            }

            this.onPlanetPhysicsPostStep(dt, playerState);
        }

        this.vehicle.group.position.copy(playerState.pos);
        this.suctionStreaks.update(frameDt, playerState);

        if (collected) playCollectSound(playerState.cargo);
        if (useSleep) {
            if (matricesDirty) this.instancedItems.instanceMatrix.needsUpdate = true;
        } else {
            for (let i = 0; i < count; i++) if (this.active[i]) this.syncInstanceMatrix(i);
            this.instancedItems.instanceMatrix.needsUpdate = true;
        }
        if (hudDirty) this.onHUDChange(false);

        if (this.worldDirty && (this.worldSaveTimer += frameDt) >= 2.0) {
            this.worldSaveTimer = 0;
            this.saveWorldState();
        }
    }
}