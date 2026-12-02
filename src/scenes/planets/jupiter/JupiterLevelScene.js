import * as THREE from 'three';
import { SAVE_KEYS } from '../../../config/saveKeys.js';
import { playCollectSound } from '../../../core/audio.js';
import { CelebrationBurst } from '../../../effects/CelebrationBurst.js';
import { deterministic01 } from '../../../utils/math.js';
import { PlanetLevelScene } from '../shared/PlanetLevelScene.js';
import { setupJupiterEnvironment } from './jupiterScenery.js';

export class JupiterLevelScene extends PlanetLevelScene {
    constructor(vehicle, onHUDChange, itemConfig = {}) {
        const userOnWorldCleared = itemConfig.onWorldCleared;
        const arenaHalfSize = itemConfig.arenaHalfSize ?? 60;

        super(vehicle, onHUDChange, {
            ...itemConfig,
            count: itemConfig.count ?? 50000,
            arenaHalfSize,
            basePos: itemConfig.basePos ?? new THREE.Vector3(0, 0, 0),
            baseRadius: itemConfig.baseRadius ?? 7.5,
            safeShipMargin: itemConfig.safeShipMargin ?? 5.5,
            saveKey: SAVE_KEYS.WORLD_JUPITER,
            skyColor: 0x1c0d06,
            fogNear: 50,
            fogFar: 185,
            fenceStyle: 'none',
            padRingColor: 0x38bdf8,
            shipAccentColor: 0x38bdf8,
            metalness: 0.85,
            roughness: 0.18,
            geometry: itemConfig.geometry || new THREE.BoxGeometry(0.44, 0.5, 0.44),
            onWorldCleared: () => {
                this.celebration?.spawn();
                userOnWorldCleared?.();
            }
        });

        this.instancedItems.castShadow = false;
        this.instancedItems.receiveShadow = false;

        if (!this.itemAwake) {
            this.itemAwake = new Uint8Array(this.itemConfig.count);
        }
        this.moons = setupJupiterEnvironment(this.scene, this.arenaHalfSize);

        this.celebration = new CelebrationBurst(this.scene, {
            colors: [0xf59e0b, 0xfef08a, 0x38bdf8, 0xfb7185],
            count: 110,
            size: 0.34,
            minRadius: this.baseRadius,
            maxRadius: 26,
            minY: 0.8,
            rangeY: 2.0,
            speedXZ: 12,
            minVy: 10,
            rangeVy: 12,
            minRot: 5,
            rangeRot: 6,
            minLife: 2.2,
            rangeLife: 1.0,
            gravity: 12
        });

        this.layoutNonOverlappingGrid();
    }

    ensureGridPositions() {
        const count = this.itemConfig.count;
        if (this._gridPosX && this._gridPosZ) return;

        this._gridPosX = new Float32Array(count);
        this._gridPosZ = new Float32Array(count);

        const limit = this.arenaHalfSize - 1.1;
        const span = limit * 2;
        const safeDist = this.safeShipDistance + 0.4;
        const safeDistSq = safeDist * safeDist;
        const safeArea = Math.PI * safeDistSq;
        const areaFactor = 1 + safeArea / Math.max(1, span * span - safeArea);

        let cols = Math.ceil(Math.sqrt(count * areaFactor * 1.02));
        while (true) {
            const testStep = span / cols;
            let validCount = 0;
            for (let gz = 0; gz < cols; gz++) {
                const z = -limit + (gz + 0.5) * testStep;
                const dz = z - this.basePos.z;
                for (let gx = 0; gx < cols; gx++) {
                    const x = -limit + (gx + 0.5) * testStep;
                    const dx = x - this.basePos.x;
                    if (dx * dx + dz * dz >= safeDistSq) validCount++;
                }
            }
            if (validCount >= count) break;
            cols++;
        }

        const step = span / cols;
        const maxJitter = Math.max(0, (step - 0.48) * 0.4);

        let slot = 0;
        for (let i = 0; i < count; i++) {
            let x = 0;
            let z = 0;
            while (slot < cols * cols) {
                const gx = slot % cols;
                const gz = Math.floor(slot / cols);
                slot++;

                const jx = (deterministic01(i * 11 + 3) * 2 - 1) * maxJitter;
                const jz = (deterministic01(i * 11 + 7) * 2 - 1) * maxJitter;
                x = -limit + (gx + 0.5) * step + jx;
                z = -limit + (gz + 0.5) * step + jz;

                const dx = x - this.basePos.x;
                const dz = z - this.basePos.z;
                if (dx * dx + dz * dz >= safeDistSq) {
                    break;
                }
            }

            this._gridPosX[i] = x;
            this._gridPosZ[i] = z;
        }
    }

    getInitialItemPosition(i) {
        this.ensureGridPositions();
        this.radiusArr[i] = 0.23 * (this.scaleX[i] || 1);
        return {
            x: this._gridPosX[i],
            y: this.radiusArr[i],
            z: this._gridPosZ[i]
        };
    }

    layoutNonOverlappingGrid() {
        const count = this.itemConfig.count;
        if (!this.itemAwake) {
            this.itemAwake = new Uint8Array(count);
        }
        this.ensureGridPositions();

        for (let i = 0; i < count; i++) {
            this.radiusArr[i] = 0.23 * this.scaleX[i];
            this.posX[i] = this._gridPosX[i];
            this.posZ[i] = this._gridPosZ[i];
            this.posY[i] = this.radiusArr[i];
            this.velX[i] = this.velY[i] = this.velZ[i] = 0;
            this.rotX[i] = 0;
            this.rotZ[i] = 0;
            this.itemAwake[i] = 0;
            this.syncInstanceMatrix(i);
        }

        this.instancedItems.instanceMatrix.needsUpdate = true;
    }

    spawnItems(forceFresh = false) {
        super.spawnItems(forceFresh);
        const count = this.itemConfig.count;
        if (!this.itemAwake) {
            this.itemAwake = new Uint8Array(count);
        }
        for (let i = 0; i < count; i++) {
            this.rotX[i] = 0;
            this.rotZ[i] = 0;
            this.itemAwake[i] = 0;
            if (this.active[i]) {
                this.syncInstanceMatrix(i);
            }
        }
        this.instancedItems.instanceMatrix.needsUpdate = true;
    }

    scatterDropItems(indices) {
        super.scatterDropItems(indices);
        if (!indices?.length) return;
        if (!this.itemAwake) {
            this.itemAwake = new Uint8Array(this.itemConfig.count);
        }
        for (let k = 0; k < indices.length; k++) {
            const idx = indices[k];
            if (idx >= 0 && idx < this.itemConfig.count) {
                this.rotX[idx] = 0;
                this.rotZ[idx] = 0;
                this.itemAwake[idx] = 0;
                this.syncInstanceMatrix(idx);
            }
        }
        this.instancedItems.instanceMatrix.needsUpdate = true;
    }

    detonateBazooka(impactPos, explosionRadius, playerState) {
        const prevRemaining = this.remaining;
        super.detonateBazooka(impactPos, explosionRadius, playerState);

        const expRadSq = (explosionRadius * 1.75) ** 2;
        for (let i = 0; i < this.itemConfig.count; i++) {
            if (!this.active[i]) {
                this.itemAwake[i] = 0;
                continue;
            }
            const dx = this.posX[i] - impactPos.x;
            const dz = this.posZ[i] - impactPos.z;
            if (dx * dx + dz * dz <= expRadSq) {
                this.itemAwake[i] = 1;
            }
        }
        if (this.remaining !== prevRemaining) {
            this.instancedItems.instanceMatrix.needsUpdate = true;
        }
    }

    update(frameDt, playerState) {
        if (this.moons) {
            this.moons.rotation.y += frameDt * 0.015;
        }
        this.celebration?.update(frameDt);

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
                const dx = px - this.posX[i];
                const dz = pz - this.posZ[i];
                if (!this.itemAwake[i] && dx * dx + dz * dz > activeZoneRSq) continue;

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
                let z = this.posZ[i];
                const dx = px - x;
                const dz = pz - z;
                const distSq = dx * dx + dz * dz;

                if (!this.itemAwake[i] && distSq > activeZoneRSq) continue;

                let y = this.posY[i];
                let vx = this.velX[i];
                let vy = this.velY[i];
                let vz = this.velZ[i];
                const r = this.radiusArr[i];

                if (Math.hypot(x - this.basePos.x, z - this.basePos.z) < this.baseRadius) {
                    this.active[i] = 0;
                    this.itemAwake[i] = 0;
                    this.remaining--;
                    hudDirty = this.worldDirty = matricesDirty = true;
                    this.syncInstanceMatrix(i);
                    this.spawnFlyingItem(new THREE.Vector3(x, y, z), this.colorHexArr[i], this.valueArr[i], this.scaleX[i]);
                    continue;
                }

                const minPD = playerState.bodyRadius + r;
                if (distSq < minPD * minPD && y < 1.6) {
                    this.itemAwake[i] = 1;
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

                if (isTwinFork && y < forkMaxY && distSq < (forkFrontDist + 3) ** 2) {
                    const relX = -dx;
                    const relZ = -dz;
                    const along = relX * fwdX + relZ * fwdZ;
                    const lat = relX * rightX + relZ * rightZ;
                    const absLat = Math.abs(lat);

                    if (along >= forkMinDist - r && along <= forkFrontDist + r && absLat <= forkHalfW + r) {
                        this.itemAwake[i] = 1;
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
                    this.itemAwake[i] = 1;
                    if (step === 0) {
                        this.suctionStreaks.trySpawn(x, y + 0.15, z);
                    }
                    if (distSq < colRadSq && y < 1.8) {
                        this.active[i] = 0;
                        this.itemAwake[i] = 0;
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
                } else if (this.itemAwake[i]) {
                    vy -= 30 * dt;
                }

                if (!this.itemAwake[i]) continue;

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
                                    this.itemAwake[j] = 1;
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

                if (step === subSteps - 1) {
                    this.syncInstanceMatrix(i);
                    matricesDirty = true;
                    if (y <= r + 0.001 && Math.abs(vx) + Math.abs(vz) < 0.02 && distSq > activeZoneRSq) {
                        this.velX[i] = this.velY[i] = this.velZ[i] = 0;
                        this.itemAwake[i] = 0;
                    }
                }
            }
        }

        this.vehicle.group.position.copy(playerState.pos);
        this.suctionStreaks.update(frameDt, playerState);

        if (collected) playCollectSound(playerState.cargo);
        if (matricesDirty) this.instancedItems.instanceMatrix.needsUpdate = true;
        if (hudDirty) this.onHUDChange(false);

        if (this.worldDirty && (this.worldSaveTimer += frameDt) >= 2.0) {
            this.worldSaveTimer = 0;
            this.saveWorldState();
        }
    }
}