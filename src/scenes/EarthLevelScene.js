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
            geometry: itemConfig.geometry || new THREE.DodecahedronGeometry(0.32, 0),
            spawnLayout: 'rows',
            rowCount: itemConfig.rowCount ?? 18,
            rowSpread: itemConfig.rowSpread ?? 0.45,
            rowHeight: itemConfig.rowHeight ?? 0.85
        });

        this.setupCropFurrows();
    }

    setupCropFurrows() {
        const limit = this.arenaHalfSize - 1.2;
        const rows = Math.max(2, this.itemConfig.rowCount);
        const span = limit * 2;
        const step = span / rows;

        const furrowMat = new THREE.MeshStandardMaterial({
            color: 0x453222,
            roughness: 0.95
        });
        const furrowGeo = new THREE.PlaneGeometry(1.15, span);
        furrowGeo.rotateX(-Math.PI / 2);

        const group = new THREE.Group();
        for (let r = 0; r < rows; r++) {
            const rx = -limit + step * (r + 0.5);
            const strip = new THREE.Mesh(furrowGeo, furrowMat);
            strip.position.set(rx, 0.015, 0);
            strip.receiveShadow = true;
            group.add(strip);
        }
        this.scene.add(group);
    }
}