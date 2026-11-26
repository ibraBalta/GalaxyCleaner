import * as THREE from 'three';
import { PlanetLevelScene } from './PlanetLevelScene.js';

export class EarthLevelScene extends PlanetLevelScene {
    constructor(vehicle, onHUDChange, itemConfig = {}) {
        super(vehicle, onHUDChange, {
            ...itemConfig,
            saveKey: 'gc_world_earth_v1',
            skyColor: 0x87ceeb,
            fogNear: 45,
            fogFar: 115,
            groundColor: 0x578c46,
            groundRoughness: 0.92,
            fencePostColor: 0x5c3a21,
            fenceRailColor: 0x7c5030,
            padRingColor: 0x38bdf8,
            shipAccentColor: 0x38bdf8,
            geometry: itemConfig.geometry || new THREE.DodecahedronGeometry(0.32, 0)
        });
    }
}