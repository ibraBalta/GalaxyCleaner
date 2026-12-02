import * as THREE from 'three';
import { SAVE_KEYS } from '../../../config/saveKeys.js';
import { CelebrationBurst } from '../../../effects/CelebrationBurst.js';
import { PlanetLevelScene } from '../shared/PlanetLevelScene.js';
import { SaturnMartianRace } from './saturnMartianRace.js';
import {
    setupSaturnBackdrop,
    setupSaturnIceChunks,
    setupSaturnRingSurface
} from './saturnScenery.js';

export class SaturnLevelScene extends PlanetLevelScene {
    constructor(vehicle, onHUDChange, itemConfig = {}) {
        const userOnWorldCleared = itemConfig.onWorldCleared;
        const ringRadius = itemConfig.ringRadius ?? 60;
        const centerPos = new THREE.Vector3(0, 0, 0);

        super(vehicle, onHUDChange, {
            ...itemConfig,
            count: itemConfig.count ?? 20000,
            arenaHalfSize: ringRadius,
            basePos: centerPos,
            baseRadius: itemConfig.baseRadius ?? 7.2,
            safeShipMargin: itemConfig.safeShipMargin ?? 10.5,
            saveKey: SAVE_KEYS.WORLD_SATURN,
            skyColor: 0x03050c,
            fogNear: 90,
            fogFar: 290,
            groundColor: 0xc99654,
            groundRoughness: 0.72,
            fenceStyle: 'none',
            padRingColor: 0x38bdf8,
            shipAccentColor: 0x38bdf8,
            geometry: itemConfig.geometry || new THREE.SphereGeometry(0.32, 14, 10),
            pileCount: itemConfig.pileCount ?? 48,
            onWorldCleared: () => {
                this.activateRingHarmony(true);
                userOnWorldCleared?.();
            }
        });

        this.ringRadius = ringRadius;
        this.ringSpinSpeed = 0.18;
        this.saturnTime = 0;
        this.harmonyActive = false;
        this.harmonyProgress = 0;

        this.rotatingRingGroup = new THREE.Group();
        this.scene.add(this.rotatingRingGroup);

        this.stars = setupSaturnBackdrop(this.scene);
        setupSaturnRingSurface(this.scene, this.rotatingRingGroup, this.ringRadius, this.safeShipDistance);
        setupSaturnIceChunks(this.rotatingRingGroup, this.ringRadius);

        this.martianRace = new SaturnMartianRace(
            this.scene,
            this.rotatingRingGroup,
            this.ringRadius,
            this.safeShipDistance
        );

        this.celebration = new CelebrationBurst(this.scene, {
            colors: [0xfacc15, 0x38bdf8, 0xfde047, 0xffffff],
            count: 90,
            size: 0.28,
            minRadius: this.baseRadius,
            maxRadius: this.ringRadius - 2,
            minY: 0.6,
            rangeY: 1.5,
            speedXZ: 9,
            minVy: 8,
            rangeVy: 10,
            minRot: 5,
            rangeRot: 6,
            minLife: 2.0,
            rangeLife: 0.9,
            gravity: 12
        });

        this.redistributeItemsOnRing();

        if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.activateRingHarmony(false);
        }
    }

    redistributeItemsOnRing() {
        const maxR = this.ringRadius - 1.6;
        const minR = this.safeShipDistance + 0.5;
        const count = this.itemConfig.count;

        for (let i = 0; i < count; i++) {
            const angle = i * 2.399963229728653;
            const radius = minR + Math.sqrt((i + 0.5) / count) * (maxR - minR);
            const x = Math.cos(angle) * radius;
            const z = Math.sin(angle) * radius;

            this.posX[i] = x;
            this.posZ[i] = z;
            this.posY[i] = this.radiusArr[i] + 0.1 + ((i * 7) % 14) / 10;
            this.velX[i] = this.velY[i] = this.velZ[i] = 0;
            this.syncInstanceMatrix(i);
        }
        this.instancedItems.instanceMatrix.needsUpdate = true;
    }

    activateRingHarmony(animate = true) {
        this.harmonyActive = true;
        this.martianRace?.startRace(animate);
        if (animate) {
            this.harmonyProgress = 0.01;
            this.celebration?.spawn();
        } else {
            this.harmonyProgress = 1;
        }
    }

    spawnItems(forceFresh = false) {
        super.spawnItems(forceFresh);
        this.redistributeItemsOnRing();
        if (forceFresh) {
            this.harmonyActive = false;
            this.harmonyProgress = 0;
            this.martianRace?.reset();
        } else if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.activateRingHarmony(false);
        }
    }

    onPlanetUpdate(frameDt, playerState) {
        this.saturnTime += frameDt;
        const spinDelta = this.ringSpinSpeed * frameDt;

        this.rotatingRingGroup.rotation.y += spinDelta;
        if (this.stars) {
            this.stars.rotation.y += spinDelta * 0.1;
        }

        const maxPlayerR = this.ringRadius - 1.8;
        const distFromCenter = Math.hypot(playerState.pos.x, playerState.pos.z);
        if (distFromCenter > maxPlayerR && distFromCenter > 0.0001) {
            const nx = playerState.pos.x / distFromCenter;
            const nz = playerState.pos.z / distFromCenter;
            playerState.pos.x = nx * maxPlayerR;
            playerState.pos.z = nz * maxPlayerR;
            const vn = playerState.vel.x * nx + playerState.vel.z * nz;
            if (vn > 0) {
                playerState.vel.x -= vn * nx;
                playerState.vel.z -= vn * nz;
            }
        }

        const cosS = Math.cos(spinDelta);
        const sinS = Math.sin(spinDelta);
        const fixedCenterR2 = this.safeShipDistance * this.safeShipDistance;
        for (let i = 0; i < this.itemConfig.count; i++) {
            if (!this.active[i]) continue;
            const x = this.posX[i];
            const z = this.posZ[i];
            if (x * x + z * z < fixedCenterR2) continue;
            this.posX[i] = x * cosS - z * sinS;
            this.posZ[i] = x * sinS + z * cosS;
        }

        if (this.harmonyActive && this.harmonyProgress < 1) {
            this.harmonyProgress = Math.min(1, this.harmonyProgress + frameDt * 0.6);
        }

        this.martianRace?.update(frameDt);
        this.celebration.update(frameDt);
    }

    onStepItemPhysics(i, dt, x, y, z, vx, vy, vz, r) {
        const maxItemR = this.ringRadius - r - 0.5;
        const rSq = x * x + z * z;
        if (rSq > maxItemR * maxItemR && rSq > 0.0001) {
            const d = Math.sqrt(rSq);
            const nx = x / d;
            const nz = z / d;
            x = nx * maxItemR;
            z = nz * maxItemR;
            const vn = vx * nx + vz * nz;
            if (vn > 0) {
                vx -= 1.35 * vn * nx;
                vz -= 1.35 * vn * nz;
            }
        }
        return { x, y, z, vx, vy, vz };
    }
}