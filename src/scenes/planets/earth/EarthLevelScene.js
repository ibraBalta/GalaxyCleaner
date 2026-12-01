import * as THREE from 'three';
import { SAVE_KEYS } from '../../../config/saveKeys.js';
import { CelebrationBurst } from '../../../effects/CelebrationBurst.js';
import { PlanetLevelScene } from '../shared/PlanetLevelScene.js';
import { EarthAnimals } from './earthAnimals.js';
import { EarthCornField } from './earthCornField.js';
import { setupEarthCountryside, setupEarthFarmAndHouse } from './earthDecor.js';

export class EarthLevelScene extends PlanetLevelScene {
    constructor(vehicle, onHUDChange, itemConfig = {}) {
        const userOnWorldCleared = itemConfig.onWorldCleared;
        super(vehicle, onHUDChange, {
            ...itemConfig,
            saveKey: SAVE_KEYS.WORLD_EARTH,
            skyColor: 0x87ceeb,
            fogNear: 75,
            fogFar: 220,
            groundColor: 0x578c46,
            groundRoughness: 0.92,
            fenceStyle: 'wood_gate',
            fencePostColor: 0x5c3a21,
            fenceRailColor: 0x7c5030,
            padRingColor: 0x38bdf8,
            shipAccentColor: 0x38bdf8,
            geometry: itemConfig.geometry || new THREE.DodecahedronGeometry(0.32, 0),
            spawnLayout: 'rows',
            rowCount: itemConfig.rowCount ?? 18,
            rowSpread: Math.min(itemConfig.rowSpread ?? 0.32, 0.34),
            rowHeight: itemConfig.rowHeight ?? 0.85,
            safeShipMargin: itemConfig.safeShipMargin ?? 2.2,
            onWorldCleared: () => {
                this.bloomCornField(true);
                userOnWorldCleared?.();
            }
        });

        this.decorTime = 0;
        this.cornField = new EarthCornField(
            this.scene,
            this.arenaHalfSize,
            this.itemConfig.rowCount,
            this.basePos,
            this.baseRadius
        );
        this.celebration = new CelebrationBurst(this.scene, {
            colors: [0xfacc15, 0x4ade80, 0x38bdf8, 0xfbbf24, 0xffffff],
            count: 90,
            size: 0.26,
            maxRadius: this.arenaHalfSize - 4,
            gravity: 14
        });

        setupEarthCountryside(this.scene);
        setupEarthFarmAndHouse(this.scene);
        this.animals = new EarthAnimals(this.scene);

        if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.bloomCornField(false);
        }
    }

    bloomCornField(animate = true) {
        this.cornField?.bloom(animate);
        if (animate) {
            this.celebration?.spawn();
        }
    }

    spawnItems(forceFresh = false) {
        super.spawnItems(forceFresh);
        if (forceFresh) {
            this.cornField?.reset();
        } else if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.bloomCornField(false);
        }
    }

    onPlanetUpdate(frameDt) {
        this.decorTime += frameDt;
        this.cornField.update(frameDt, this.decorTime);
        this.celebration.update(frameDt);
        this.animals.update(this.decorTime);
    }
}
