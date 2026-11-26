import * as THREE from 'three';
import { PlanetLevelScene } from './PlanetLevelScene.js';

export class MarsLevelScene extends PlanetLevelScene {
    constructor(vehicle, onHUDChange, itemConfig = {}) {
        super(vehicle, onHUDChange, {
            ...itemConfig,
            saveKey: 'gc_world_mars_v1',
            skyColor: 0xb84a27,
            fogNear: 40,
            fogFar: 105,
            groundColor: 0x9e3b1e,
            groundRoughness: 0.95,
            fencePostColor: 0x3f2318,
            fenceRailColor: 0x693722,
            padRingColor: 0xf97316,
            shipAccentColor: 0xfb923c,
            geometry: itemConfig.geometry || new THREE.OctahedronGeometry(0.35, 0),
            pileCount: 28
        });

        this.geyserTimer = 0;
        this.geysers = [];
        this.setupMarsProps();
    }

    setupMarsProps() {
        const rockMat = new THREE.MeshStandardMaterial({
            color: 0x6b2714,
            roughness: 0.9,
            metalness: 0.15
        });

        const rockSpots = [
            [-14, 16, 1.6],
            [18, -12, 2.1],
            [24, 22, 1.3],
            [-22, -8, 1.8],
            [8, 28, 1.5]
        ];
        for (const [rx, rz, rScale] of rockSpots) {
            if (Math.hypot(rx - this.basePos.x, rz - this.basePos.z) < this.safeShipDistance) continue;
            const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rScale, 0), rockMat);
            rock.position.set(rx, rScale * 0.45, rz);
            rock.rotation.set(0.2, rx, 0.15);
            rock.castShadow = true;
            rock.receiveShadow = true;
            this.scene.add(rock);
        }

        const geyserCoords = [
            [-8, 12],
            [14, 8],
            [10, -22]
        ];

        for (const [gx, gz] of geyserCoords) {
            const group = new THREE.Group();
            group.position.set(gx, 0.04, gz);

            const ring = new THREE.Mesh(
                new THREE.RingGeometry(2.6, 3.1, 36),
                new THREE.MeshBasicMaterial({ color: 0xfb923c, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
            );
            ring.rotation.x = -Math.PI / 2;
            group.add(ring);

            const plume = new THREE.Mesh(
                new THREE.CylinderGeometry(0.6, 2.2, 4.5, 20, 1, true),
                new THREE.MeshBasicMaterial({
                    color: 0xfdba74,
                    transparent: true,
                    opacity: 0.25,
                    side: THREE.DoubleSide
                })
            );
            plume.position.y = 2.25;
            group.add(plume);

            this.scene.add(group);
            this.geysers.push({ x: gx, z: gz, radius: 3.1, plume, ring });
        }
    }

    onPlanetUpdate(frameDt) {
        this.geyserTimer += frameDt * 2.4;
        const pulse = 0.55 + 0.45 * Math.sin(this.geyserTimer);
        for (let g = 0; g < this.geysers.length; g++) {
            const geyser = this.geysers[g];
            geyser.plume.scale.set(0.8 + pulse * 0.45, 0.7 + pulse * 0.6, 0.8 + pulse * 0.45);
            geyser.plume.material.opacity = 0.14 + pulse * 0.22;
            geyser.ring.rotation.z += frameDt * 1.4;
        }
    }

    onStepItemPhysics(i, dt, x, y, z, vx, vy, vz, r) {
        for (let g = 0; g < this.geysers.length; g++) {
            const geyser = this.geysers[g];
            const dSq = (x - geyser.x) * (x - geyser.x) + (z - geyser.z) * (z - geyser.z);
            if (dSq < geyser.radius * geyser.radius && y < 3.5) {
                vy += 38 * dt;
                vx += (Math.sin(i * 1.7 + this.geyserTimer) * 6) * dt;
                vz += (Math.cos(i * 2.3 + this.geyserTimer) * 6) * dt;
            }
        }
        return { x, y, z, vx, vy, vz };
    }
}