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
            fenceStyle: 'canyon',
            wallBaseColor: 0x5c2010,
            wallTopColor: 0x82311a,
            padRingColor: 0x38bdf8,
            shipAccentColor: 0x38bdf8,
            geometry: itemConfig.geometry || new THREE.OctahedronGeometry(0.35, 0),
            pileCount: itemConfig.pileCount ?? 85
        });

        this.ufoTime = 0;
        this.rocks = [];
        this.ufos = [];
        this.ejectCooldown = new Float32Array(this.itemConfig.count);

        this.setupMarsProps();
        this.pushInitialItemsOutOfRocks();
        this.setupRoamingUFOs();
    }

    setupMarsProps() {
        const rockMainMat = new THREE.MeshStandardMaterial({
            color: 0x6b2714,
            roughness: 0.92,
            metalness: 0.1,
            flatShading: true
        });
        const rockAccentMat = new THREE.MeshStandardMaterial({
            color: 0x85341c,
            roughness: 0.88,
            metalness: 0.12,
            flatShading: true
        });
        const rockGeo = new THREE.DodecahedronGeometry(1, 1);

        const rockSpots = [
            [-14, 16, 2.2],
            [18, -12, 2.6],
            [24, 22, 1.9],
            [-22, -8, 2.3],
            [8, 28, 2.1],
            [-4, -22, 2.0]
        ];

        for (let idx = 0; idx < rockSpots.length; idx++) {
            const [rx, rz, radius] = rockSpots[idx];
            if (Math.hypot(rx - this.basePos.x, rz - this.basePos.z) < this.safeShipDistance + radius) continue;

            const cluster = new THREE.Group();
            cluster.position.set(rx, 0, rz);

            const mainH = radius * 1.15;
            const mainRock = new THREE.Mesh(rockGeo, rockMainMat);
            mainRock.position.set(0, mainH * 0.42, 0);
            mainRock.scale.set(radius * 0.96, mainH * 0.55, radius * 0.92);
            mainRock.rotation.set(0.18, idx * 1.1, -0.14);
            mainRock.castShadow = mainRock.receiveShadow = true;
            cluster.add(mainRock);

            for (let s = 0; s < 2; s++) {
                const ang = idx * 1.7 + s * 2.4;
                const dist = radius * 0.52;
                const subR = radius * (0.42 + s * 0.1);
                const subRock = new THREE.Mesh(rockGeo, rockAccentMat);
                subRock.position.set(Math.cos(ang) * dist, subR * 0.38, Math.sin(ang) * dist);
                subRock.scale.set(subR, subR * 0.65, subR * 0.9);
                subRock.rotation.set(0.3 * s, ang, 0.2);
                subRock.castShadow = subRock.receiveShadow = true;
                cluster.add(subRock);
            }

            this.scene.add(cluster);
            this.rocks.push({
                x: rx,
                z: rz,
                radius: radius * 0.92,
                height: mainH * 0.95
            });
        }
    }

    pushInitialItemsOutOfRocks() {
        if (!this.rocks.length) return;
        const limit = this.arenaHalfSize - 1.2;

        for (let i = 0; i < this.itemConfig.count; i++) {
            if (!this.active[i]) continue;
            let x = this.posX[i];
            let z = this.posZ[i];
            const r = this.radiusArr[i];
            let moved = false;

            for (const rock of this.rocks) {
                const dx = x - rock.x;
                const dz = z - rock.z;
                const minD = rock.radius + r + 0.12;
                const dSq = dx * dx + dz * dz;
                if (dSq < minD * minD) {
                    const d = Math.sqrt(dSq) || 0.001;
                    const nx = dSq > 0.0001 ? dx / d : Math.cos(i);
                    const nz = dSq > 0.0001 ? dz / d : Math.sin(i);
                    x = Math.max(-limit, Math.min(limit, rock.x + nx * minD));
                    z = Math.max(-limit, Math.min(limit, rock.z + nz * minD));
                    moved = true;
                }
            }

            if (moved) {
                this.posX[i] = x;
                this.posZ[i] = z;
                this.syncInstanceMatrix(i);
            }
        }
        this.instancedItems.instanceMatrix.needsUpdate = true;
    }

    pickRandomUFOTarget(currentX, currentZ) {
        const limit = this.arenaHalfSize - 7.5;
        for (let attempt = 0; attempt < 40; attempt++) {
            const tx = (Math.random() * 2 - 1) * limit;
            const tz = (Math.random() * 2 - 1) * limit;
            if (Math.hypot(tx - this.basePos.x, tz - this.basePos.z) < this.safeShipDistance + 3) continue;
            if (Math.hypot(tx - currentX, tz - currentZ) < 14) continue;
            return { x: tx, z: tz };
        }
        return { x: -this.basePos.x * 0.5, z: -this.basePos.z * 0.5 };
    }

    createUFOMesh() {
        const ufoGroup = new THREE.Group();

        const hullDarkMat = new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            metalness: 0.85,
            roughness: 0.22
        });
        const hullSilverMat = new THREE.MeshStandardMaterial({
            color: 0xcbd5e1,
            metalness: 0.82,
            roughness: 0.25
        });
        const domeMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.75,
            roughness: 0.12,
            metalness: 0.2
        });
        const lightCyanMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
        const lightAmberMat = new THREE.MeshBasicMaterial({ color: 0xfdba74 });

        const craft = new THREE.Group();
        craft.position.y = 7.4;

        const upperDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 2.95, 0.52, 28), hullSilverMat);
        upperDisc.position.y = 0.26;
        upperDisc.castShadow = true;
        craft.add(upperDisc);

        const lowerDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.95, 1.35, 0.45, 28), hullDarkMat);
        lowerDisc.position.y = -0.22;
        lowerDisc.castShadow = true;
        craft.add(lowerDisc);

        const dome = new THREE.Mesh(
            new THREE.SphereGeometry(1.28, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
            domeMat
        );
        dome.position.y = 0.48;
        craft.add(dome);

        const collar = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.09, 10, 28), hullDarkMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 0.5;
        craft.add(collar);

        const spinnerRing = new THREE.Group();
        const rimTorus = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.11, 10, 32), hullDarkMat);
        rimTorus.rotation.x = Math.PI / 2;
        spinnerRing.add(rimTorus);

        const lightGeo = new THREE.SphereGeometry(0.14, 10, 10);
        for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            const bulb = new THREE.Mesh(lightGeo, k % 2 === 0 ? lightCyanMat : lightAmberMat);
            bulb.position.set(Math.cos(a) * 2.92, 0.04, Math.sin(a) * 2.92);
            spinnerRing.add(bulb);
        }
        craft.add(spinnerRing);

        const emitterRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.1, 10, 24), lightCyanMat);
        emitterRing.rotation.x = Math.PI / 2;
        emitterRing.position.y = -0.44;
        craft.add(emitterRing);

        const emitterCore = new THREE.Mesh(new THREE.CircleGeometry(0.88, 24), lightCyanMat);
        emitterCore.rotation.x = Math.PI / 2;
        emitterCore.position.y = -0.45;
        craft.add(emitterCore);

        ufoGroup.add(craft);

        const beamOuter = new THREE.Mesh(
            new THREE.CylinderGeometry(0.9, 4.3, 7.1, 28, 1, true),
            new THREE.MeshBasicMaterial({
                color: 0x38bdf8,
                transparent: true,
                opacity: 0.16,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        beamOuter.position.y = 3.55;
        ufoGroup.add(beamOuter);

        const beamInner = new THREE.Mesh(
            new THREE.CylinderGeometry(0.45, 2.2, 7.1, 24, 1, true),
            new THREE.MeshBasicMaterial({
                color: 0xe0f2fe,
                transparent: true,
                opacity: 0.24,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        beamInner.position.y = 3.55;
        ufoGroup.add(beamInner);

        const groundHalo = new THREE.Mesh(
            new THREE.RingGeometry(3.8, 4.45, 40),
            new THREE.MeshBasicMaterial({
                color: 0x38bdf8,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.72,
                depthWrite: false
            })
        );
        groundHalo.rotation.x = -Math.PI / 2;
        groundHalo.position.y = 0.05;
        ufoGroup.add(groundHalo);

        const groundPulse = new THREE.Mesh(
            new THREE.RingGeometry(1.2, 3.8, 36),
            new THREE.MeshBasicMaterial({
                color: 0x7dd3fc,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.2,
                depthWrite: false
            })
        );
        groundPulse.rotation.x = -Math.PI / 2;
        groundPulse.position.y = 0.04;
        ufoGroup.add(groundPulse);

        this.scene.add(ufoGroup);
        return { ufoGroup, craft, spinnerRing, beamOuter, beamInner, groundHalo, groundPulse };
    }

    setupRoamingUFOs() {
        const startSpots = [
            [-10, 14],
            [18, 10],
            [12, -22]
        ];

        for (let idx = 0; idx < startSpots.length; idx++) {
            const [sx, sz] = startSpots[idx];
            const parts = this.createUFOMesh();
            parts.ufoGroup.position.set(sx, 0, sz);

            const target = this.pickRandomUFOTarget(sx, sz);
            this.ufos.push({
                ...parts,
                x: sx,
                z: sz,
                vx: 0,
                vz: 0,
                craftY: 7.4,
                targetX: target.x,
                targetZ: target.z,
                radius: 4.35,
                speed: 4.2 + idx * 0.55,
                phase: idx * 2.1,
                pauseTimer: 0
            });
        }
    }

    onPlanetUpdate(frameDt) {
        this.ufoTime += frameDt;

        for (let i = 0; i < this.ejectCooldown.length; i++) {
            if (this.ejectCooldown[i] > 0) {
                this.ejectCooldown[i] = Math.max(0, this.ejectCooldown[i] - frameDt);
            }
        }

        for (let u = 0; u < this.ufos.length; u++) {
            const ufo = this.ufos[u];

            if (ufo.pauseTimer > 0) {
                ufo.pauseTimer -= frameDt;
                ufo.vx *= Math.pow(0.05, frameDt);
                ufo.vz *= Math.pow(0.05, frameDt);
            } else {
                const dx = ufo.targetX - ufo.x;
                const dz = ufo.targetZ - ufo.z;
                const dist = Math.hypot(dx, dz);

                if (dist < 2.2) {
                    ufo.pauseTimer = 1.2 + Math.random() * 1.8;
                    const next = this.pickRandomUFOTarget(ufo.x, ufo.z);
                    ufo.targetX = next.x;
                    ufo.targetZ = next.z;
                } else {
                    const desiredVx = (dx / dist) * ufo.speed;
                    const desiredVz = (dz / dist) * ufo.speed;
                    const steer = Math.min(1, frameDt * 2.2);
                    ufo.vx += (desiredVx - ufo.vx) * steer;
                    ufo.vz += (desiredVz - ufo.vz) * steer;
                }
            }

            ufo.x += ufo.vx * frameDt;
            ufo.z += ufo.vz * frameDt;

            const bdx = ufo.x - this.basePos.x;
            const bdz = ufo.z - this.basePos.z;
            const bDist = Math.hypot(bdx, bdz);
            const minBaseDist = this.baseRadius + ufo.radius + 1.5;
            if (bDist < minBaseDist && bDist > 0.001) {
                ufo.x = this.basePos.x + (bdx / bDist) * minBaseDist;
                ufo.z = this.basePos.z + (bdz / bDist) * minBaseDist;
                const next = this.pickRandomUFOTarget(ufo.x, ufo.z);
                ufo.targetX = next.x;
                ufo.targetZ = next.z;
            }

            ufo.ufoGroup.position.set(ufo.x, 0, ufo.z);

            const hoverY = 7.4 + Math.sin(this.ufoTime * 2.2 + ufo.phase) * 0.35;
            ufo.craftY = hoverY;
            ufo.craft.position.y = hoverY;
            ufo.craft.rotation.z = THREE.MathUtils.lerp(ufo.craft.rotation.z, -ufo.vx * 0.045, frameDt * 5);
            ufo.craft.rotation.x = THREE.MathUtils.lerp(ufo.craft.rotation.x, ufo.vz * 0.045, frameDt * 5);
            ufo.spinnerRing.rotation.y += frameDt * 3.2;

            const pulse = 0.5 + 0.5 * Math.sin(this.ufoTime * 3.5 + ufo.phase);
            ufo.beamOuter.material.opacity = 0.12 + pulse * 0.08;
            ufo.beamInner.material.opacity = 0.18 + pulse * 0.14;
            ufo.groundHalo.rotation.z += frameDt * 1.5;
            const wave = (this.ufoTime * 0.85 + ufo.phase) % 1;
            ufo.groundPulse.scale.setScalar(0.35 + wave * 0.72);
            ufo.groundPulse.material.opacity = (1 - wave) * 0.35;
        }
    }

    onStepItemPhysics(i, dt, x, y, z, vx, vy, vz, r) {
        // 1. Aspiration + éjection vers l'arrière à 90% de la hauteur de l'OVNI
        for (let u = 0; u < this.ufos.length; u++) {
            const ufo = this.ufos[u];
            const dx = ufo.x - x;
            const dz = ufo.z - z;
            const dSq = dx * dx + dz * dz;
            const maxPullY = ufo.craftY * 0.9;

            if (dSq < ufo.radius * ufo.radius && y < ufo.craftY + 0.4) {
                const dist = Math.sqrt(dSq) || 0.001;
                const nxToUfo = dx / dist;
                const nzToUfo = dz / dist;

                if (y + r >= maxPullY || this.ejectCooldown[i] > 0) {
                    const ufoSpeed = Math.hypot(ufo.vx, ufo.vz);
                    let backX = -nxToUfo;
                    let backZ = -nzToUfo;
                    if (ufoSpeed > 0.35) {
                        backX = -ufo.vx / ufoSpeed;
                        backZ = -ufo.vz / ufoSpeed;
                    }

                    if (y + r >= maxPullY) {
                        y = Math.min(y, maxPullY - r);
                        this.ejectCooldown[i] = 0.45;
                        vx = backX * 14.5 + (-nxToUfo) * 4.5;
                        vz = backZ * 14.5 + (-nzToUfo) * 4.5;
                        vy = Math.min(vy, -2.5);
                    } else {
                        vx += backX * 26 * dt;
                        vz += backZ * 26 * dt;
                        vy -= 14 * dt;
                    }
                } else {
                    const factor = 1 - dist / ufo.radius;
                    vy += (28 + factor * 24) * dt;
                    vx += (nxToUfo * 14 * factor + (-nzToUfo) * 7) * dt;
                    vz += (nzToUfo * 14 * factor + (nxToUfo) * 7) * dt;
                }
            }
        }

        // 2. Collisions douces des items avec les rochers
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