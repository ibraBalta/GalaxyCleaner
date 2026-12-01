import * as THREE from 'three';
import { SAVE_KEYS } from '../../../config/saveKeys.js';
import { CelebrationBurst } from '../../../effects/CelebrationBurst.js';
import { deterministic01 } from '../../../utils/math.js';
import { PlanetLevelScene } from '../shared/PlanetLevelScene.js';
import { MarsColony } from './marsColony.js';
import { setupMarsPerimeterBorders, setupMarsProps, setupOuterMarsScenery } from './marsEnvironment.js';
import { MarsUfoFleet } from './marsUfos.js';

const MARS_SALT = 0x27d4eb2d;

export class MarsLevelScene extends PlanetLevelScene {
    constructor(vehicle, onHUDChange, itemConfig = {}) {
        const userOnWorldCleared = itemConfig.onWorldCleared;
        super(vehicle, onHUDChange, {
            ...itemConfig,
            saveKey: SAVE_KEYS.WORLD_MARS,
            skyColor: 0xb84a27,
            fogNear: 40,
            fogFar: 105,
            groundColor: 0x9e3b1e,
            groundRoughness: 0.95,
            fenceStyle: 'canyon',
            wallBaseColor: 0x5c2010,
            wallTopColor: 0x82311a,
            padRingColor: 0x38bdf8,
            shipAccentColor: 0x38bdf8,
            geometry: itemConfig.geometry || new THREE.OctahedronGeometry(0.35, 0),
            pileCount: itemConfig.pileCount ?? 54,
            onWorldCleared: () => {
                this.spawnMartianColony(true);
                userOnWorldCleared?.();
            }
        });

        this.ufoTime = 0;
        this.rocks = setupMarsProps(this.scene, this.arenaHalfSize, this.basePos, this.safeShipDistance);
        this.borderBeacons = setupMarsPerimeterBorders(this.scene, this.arenaHalfSize);
        setupOuterMarsScenery(this.scene, this.arenaHalfSize);

        this.arrangeFixedMarsPiles();
        this.pushInitialItemsOutOfRocks();

        this.ufoFleet = new MarsUfoFleet(
            this.scene,
            this.arenaHalfSize,
            this.basePos,
            this.baseRadius,
            this.safeShipDistance,
            this.itemConfig.count
        );
        this.colony = new MarsColony(
            this.scene,
            this.arenaHalfSize,
            this.basePos,
            this.baseRadius,
            this.rocks
        );
        this.celebration = new CelebrationBurst(this.scene, {
            colors: [0x4ade80, 0x38bdf8, 0xf97316, 0xfacc15, 0xffffff],
            count: 95,
            size: 0.26,
            maxRadius: this.arenaHalfSize - 4,
            gravity: 14,
            rng: (i, slot) => deterministic01(900 + i * 5 + slot, MARS_SALT)
        });

        if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.spawnMartianColony(false);
        }
    }

    getFixedMarsPileCenters() {
        if (this._marsPileCenters) return this._marsPileCenters;

        const half = this.arenaHalfSize || 45;
        const limit = half - 5.5;
        const totalPiles = this.itemConfig.pileCount || 54;

        const cols = 8;
        const rows = 8;
        const cellW = (limit * 2) / cols;
        const cellD = (limit * 2) / rows;
        const candidates = [];

        let idx = 0;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const jx = (deterministic01(idx * 11 + 1, MARS_SALT) * 2 - 1) * (cellW * 0.32);
                const jz = (deterministic01(idx * 11 + 2, MARS_SALT) * 2 - 1) * (cellD * 0.32);
                const px = -limit + (c + 0.5) * cellW + jx;
                const pz = -limit + (r + 0.5) * cellD + jz;
                const radius = 3.2 + deterministic01(idx * 11 + 3, MARS_SALT) * 1.9;
                const height = 1.4 + deterministic01(idx * 11 + 4, MARS_SALT) * 1.4;
                const orderKey = deterministic01(idx * 11 + 5, MARS_SALT);
                idx++;

                if (Math.hypot(px - this.basePos.x, pz - this.basePos.z) < this.safeShipDistance + radius + 1.5) {
                    continue;
                }

                candidates.push({ x: px, z: pz, radius, height, orderKey });
            }
        }

        candidates.sort((a, b) => a.orderKey - b.orderKey);
        const centers = candidates.slice(0, totalPiles).map(({ x, z, radius, height }) => ({ x, z, radius, height }));

        let extra = 0;
        while (centers.length < totalPiles && extra < 120) {
            const ang = extra * 2.399963229728653;
            const radNorm = Math.sqrt((extra + 0.5) / 120);
            const dist = this.safeShipDistance + 4.0 + radNorm * (limit - this.safeShipDistance - 4.0);
            const px = Math.max(-limit, Math.min(limit, Math.cos(ang) * dist));
            const pz = Math.max(-limit, Math.min(limit, Math.sin(ang) * dist));
            const radius = 3.4 + deterministic01(500 + extra * 3, MARS_SALT) * 1.6;
            const height = 1.5 + deterministic01(501 + extra * 3, MARS_SALT) * 1.2;
            extra++;

            if (Math.hypot(px - this.basePos.x, pz - this.basePos.z) < this.safeShipDistance + radius + 1.5) {
                continue;
            }
            centers.push({ x: px, z: pz, radius, height });
        }

        this._marsPileCenters = centers;
        return centers;
    }

    pushCoordsOutOfRocks(x, z, r) {
        if (!this.rocks?.length) return { x, z };
        const limit = this.arenaHalfSize - 1.2;
        let outX = x;
        let outZ = z;

        for (let k = 0; k < this.rocks.length; k++) {
            const rock = this.rocks[k];
            const dx = outX - rock.x;
            const dz = outZ - rock.z;
            const minD = rock.radius + r + 0.12;
            const dSq = dx * dx + dz * dz;
            if (dSq < minD * minD) {
                const d = Math.sqrt(dSq) || 0.001;
                const nx = dSq > 0.0001 ? dx / d : Math.cos(k + 1);
                const nz = dSq > 0.0001 ? dz / d : Math.sin(k + 1);
                outX = Math.max(-limit, Math.min(limit, rock.x + nx * minD));
                outZ = Math.max(-limit, Math.min(limit, rock.z + nz * minD));
            }
        }

        return { x: outX, z: outZ };
    }

    getInitialItemPosition(i) {
        const count = this.itemConfig.count;
        const limit = (this.arenaHalfSize || 45) - 1.2;
        const piles = this.getFixedMarsPileCenters();
        if (!piles.length) {
            return super.getInitialItemPosition(i);
        }

        const itemsPerPile = Math.ceil(count / piles.length);
        const pIdx = i % piles.length;
        const slot = Math.floor(i / piles.length);
        const pile = piles[pIdx];

        const angle = i * 2.399963229728653;
        const rNorm = Math.sqrt(((slot % itemsPerPile) + 0.5) / itemsPerPile);
        let x = pile.x + Math.cos(angle) * rNorm * pile.radius;
        let z = pile.z + Math.sin(angle) * rNorm * pile.radius;

        const distToShip = Math.hypot(x - this.basePos.x, z - this.basePos.z);
        if (distToShip < this.safeShipDistance) {
            const safeAngle = deterministic01(i * 19 + 7, MARS_SALT) * Math.PI * 2;
            const safeDist = this.safeShipDistance + 2.0 + deterministic01(i * 19 + 8, MARS_SALT) * 6.0;
            x = this.basePos.x + Math.cos(safeAngle) * safeDist;
            z = this.basePos.z + Math.sin(safeAngle) * safeDist;
        }

        x = Math.max(-limit, Math.min(limit, x));
        z = Math.max(-limit, Math.min(limit, z));

        const r = this.radiusArr?.[i] || 0.27;
        const clear = this.pushCoordsOutOfRocks(x, z, r);

        return {
            x: clear.x,
            y: r + (1 - rNorm) * pile.height,
            z: clear.z
        };
    }

    arrangeFixedMarsPiles() {
        const count = this.itemConfig.count;
        for (let i = 0; i < count; i++) {
            const pos = this.getInitialItemPosition(i);
            this.posX[i] = pos.x;
            this.posY[i] = pos.y;
            this.posZ[i] = pos.z;
            this.velX[i] = this.velY[i] = this.velZ[i] = 0;
            this.syncInstanceMatrix(i);
        }
        this.instancedItems.instanceMatrix.needsUpdate = true;
    }

    pushInitialItemsOutOfRocks() {
        if (!this.rocks?.length) return;
        for (let i = 0; i < this.itemConfig.count; i++) {
            if (!this.active[i]) continue;
            const clear = this.pushCoordsOutOfRocks(this.posX[i], this.posZ[i], this.radiusArr[i]);
            if (clear.x !== this.posX[i] || clear.z !== this.posZ[i]) {
                this.posX[i] = clear.x;
                this.posZ[i] = clear.z;
                this.syncInstanceMatrix(i);
            }
        }
        this.instancedItems.instanceMatrix.needsUpdate = true;
    }

    onAfterItemsRestored(indices) {
        if (!this.rocks?.length || !indices?.length) return;
        for (let k = 0; k < indices.length; k++) {
            const i = indices[k];
            if (!this.active[i]) continue;
            const clear = this.pushCoordsOutOfRocks(this.posX[i], this.posZ[i], this.radiusArr[i]);
            this.posX[i] = clear.x;
            this.posZ[i] = clear.z;
            this.syncInstanceMatrix(i);
        }
    }

    spawnMartianColony(animate = true) {
        this.colony?.spawn(animate);
        if (animate) {
            this.celebration?.spawn();
        }
    }

    spawnItems(forceFresh = false) {
        super.spawnItems(forceFresh);
        if (forceFresh) {
            this.arrangeFixedMarsPiles();
            this.pushInitialItemsOutOfRocks();
            this.colony?.reset();
        } else if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.spawnMartianColony(false);
        }
    }

    onPlanetUpdate(frameDt) {
        this.ufoTime += frameDt;

        for (let b = 0; b < this.borderBeacons.length; b++) {
            const beacon = this.borderBeacons[b];
            const s = 0.85 + 0.35 * Math.sin(this.ufoTime * 3.5 + beacon.phase);
            beacon.lamp.scale.setScalar(s);
        }

        this.colony.update(frameDt, this.ufoTime);
        this.celebration.update(frameDt);
        this.ufoFleet.update(frameDt, this.ufoTime);
    }

    onStepItemPhysics(i, dt, x, y, z, vx, vy, vz, r) {
        ({ x, y, z, vx, vy, vz } = this.ufoFleet.applyTractorBeam(i, dt, x, y, z, vx, vy, vz, r));

        for (let k = 0; k < this.rocks.length; k++) {
            const rock = this.rocks[k];
            if (y - r >= rock.height) continue;

            const dx = x - rock.x;
            const dz = z - rock.z;
            const minDist = rock.radius + r;
            const dSq = dx * dx + dz * dz;

            if (dSq < minDist * minDist) {
                const dist = Math.sqrt(dSq) || 0.001;
                const nx = dSq > 0.0001 ? dx / dist : 1;
                const nz = dSq > 0.0001 ? dz / dist : 0;

                x = rock.x + nx * minDist;
                z = rock.z + nz * minDist;

                const vn = vx * nx + vz * nz;
                if (vn < 0) {
                    vx -= 1.45 * vn * nx;
                    vz -= 1.45 * vn * nz;
                }
                vx += nx * 1.5 * dt;
                vz += nz * 1.5 * dt;
            }
        }

        return { x, y, z, vx, vy, vz };
    }

    onPlanetPhysicsPostStep(dt, playerState) {
        const pRad = playerState.bodyRadius || 1.45;
        for (let k = 0; k < this.rocks.length; k++) {
            const rock = this.rocks[k];
            const dx = playerState.pos.x - rock.x;
            const dz = playerState.pos.z - rock.z;
            const minDist = rock.radius + pRad;
            const dSq = dx * dx + dz * dz;

            if (dSq < minDist * minDist) {
                const dist = Math.sqrt(dSq) || 0.001;
                const nx = dSq > 0.0001 ? dx / dist : 1;
                const nz = dSq > 0.0001 ? dz / dist : 0;

                playerState.pos.x = rock.x + nx * minDist;
                playerState.pos.z = rock.z + nz * minDist;

                const vn = playerState.vel.x * nx + playerState.vel.z * nz;
                if (vn < 0) {
                    playerState.vel.x -= 1.15 * vn * nx;
                    playerState.vel.z -= 1.15 * vn * nz;
                }
            }
        }
    }
}