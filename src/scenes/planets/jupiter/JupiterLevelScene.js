import * as THREE from 'three';
import { SAVE_KEYS } from '../../../config/saveKeys.js';
import { CelebrationBurst } from '../../../effects/CelebrationBurst.js';
import { deterministic01 } from '../../../utils/math.js';
import { PlanetLevelScene } from '../shared/PlanetLevelScene.js';
import { JupiterAlienOasis } from './jupiterAlienOasis.js';
import { setupJupiterEnvironment } from './jupiterScenery.js';

export class JupiterLevelScene extends PlanetLevelScene {
    constructor(vehicle, onHUDChange, itemConfig = {}) {
        const userOnWorldCleared = itemConfig.onWorldCleared;
        const arenaHalfSize = itemConfig.arenaHalfSize ?? 60;

        super(vehicle, onHUDChange, {
            ...itemConfig,
            count: itemConfig.count ?? 50000,
            useSleepOptimization: true,
            arenaHalfSize,
            basePos: itemConfig.basePos ?? new THREE.Vector3(0, 0, 0),
            baseRadius: itemConfig.baseRadius ?? 7.5,
            safeShipMargin: itemConfig.safeShipMargin ?? 5.5,
            saveKey: SAVE_KEYS.WORLD_JUPITER,
            skyColor: 0x5c371e,
            fogNear: 80,
            fogFar: 270,
            groundColor: 0xa66232,
            groundRoughness: 0.94,
            fenceStyle: 'none',
            padRingColor: 0x38bdf8,
            shipAccentColor: 0x38bdf8,
            metalness: 0.85,
            roughness: 0.18,
            geometry: itemConfig.geometry || new THREE.BoxGeometry(0.44, 0.5, 0.44),
            onWorldCleared: () => {
                this.bloomOasis(true);
                userOnWorldCleared?.();
            }
        });

        this.instancedItems.castShadow = false;
        this.instancedItems.receiveShadow = false;
        this.decorTime = 0;

        const env = setupJupiterEnvironment(this.scene, this.arenaHalfSize);
        this.alienOasis = new JupiterAlienOasis(
            this.scene,
            this.arenaHalfSize,
            this.basePos,
            this.baseRadius,
            env?.arenaMat ?? null
        );

        this.celebration = new CelebrationBurst(this.scene, {
            colors: [0xf59e0b, 0xfef08a, 0x38bdf8, 0x34d399],
            count: 110,
            size: 0.34,
            minRadius: this.baseRadius,
            maxRadius: 32,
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

        if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.bloomOasis(false);
        }
    }

    bloomOasis(animate = true) {
        this.alienOasis?.bloom(animate);
        if (animate) {
            this.celebration?.spawn();
        }
    }

    spawnItems(forceFresh = false) {
        super.spawnItems(forceFresh);
        if (forceFresh) {
            this.alienOasis?.reset();
        } else if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.bloomOasis(false);
        }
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

    onAfterItemsSpawned() {
        for (let i = 0; i < this.itemConfig.count; i++) {
            this.rotX[i] = 0;
            this.rotZ[i] = 0;
            if (this.active[i]) {
                this.syncInstanceMatrix(i);
            }
        }
        this.instancedItems.instanceMatrix.needsUpdate = true;
    }

    onAfterItemsRestored(indices) {
        for (let k = 0; k < indices.length; k++) {
            const idx = indices[k];
            if (idx >= 0 && idx < this.itemConfig.count) {
                this.rotX[idx] = 0;
                this.rotZ[idx] = 0;
                this.syncInstanceMatrix(idx);
            }
        }
        this.instancedItems.instanceMatrix.needsUpdate = true;
    }

    onPlanetUpdate(frameDt) {
        this.decorTime += frameDt;
        this.alienOasis?.update(frameDt, this.decorTime);
        this.celebration?.update(frameDt);
    }
}