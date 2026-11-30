import * as THREE from 'three';
import { PlanetLevelScene } from './PlanetLevelScene.js';

export class SaturnLevelScene extends PlanetLevelScene {
    constructor(vehicle, onHUDChange, itemConfig = {}) {
        const userOnWorldCleared = itemConfig.onWorldCleared;
        super(vehicle, onHUDChange, {
            ...itemConfig,
            saveKey: 'gc_world_saturn_v1',
            skyColor: 0x1a1025,
            fogNear: 55,
            fogFar: 165,
            groundColor: 0xd9a05b,
            groundRoughness: 0.72,
            fenceStyle: 'canyon',
            wallBaseColor: 0x78350f,
            wallTopColor: 0xb45309,
            padRingColor: 0xfacc15,
            shipAccentColor: 0xfacc15,
            geometry: itemConfig.geometry || new THREE.OctahedronGeometry(0.36, 1),
            pileCount: itemConfig.pileCount ?? 110,
            onWorldCleared: () => {
                this.activateRingHarmony(true);
                userOnWorldCleared?.();
            }
        });

        this.saturnTime = 0;
        this.ringParticles = null;
        this.floatingMonoliths = [];
        this.windStreams = [];
        this.harmonyActive = false;
        this.harmonyProgress = 0;
        this.celebrationParticles = [];

        this.setupSaturnSkyAndRings();
        this.setupMonoliths();
        this.pushInitialItemsOutOfMonoliths();
        this.setupWindStreams();

        if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.activateRingHarmony(false);
        }
    }

    setupSaturnSkyAndRings() {
        // Anneaux géants inclinés dans le ciel
        const ringGroup = new THREE.Group();
        ringGroup.position.set(0, 18, -75);
        ringGroup.rotation.x = 0.42;
        ringGroup.rotation.z = -0.22;

        const ringConfigs = [
            { inner: 42, outer: 56, color: 0xfde68a, opacity: 0.42 },
            { inner: 58, outer: 76, color: 0xf59e0b, opacity: 0.35 },
            { inner: 79, outer: 92, color: 0x38bdf8, opacity: 0.25 }
        ];

        for (const r of ringConfigs) {
            const mesh = new THREE.Mesh(
                new THREE.RingGeometry(r.inner, r.outer, 72),
                new THREE.MeshBasicMaterial({
                    color: r.color,
                    side: THREE.DoubleSide,
                    transparent: true,
                    opacity: r.opacity,
                    depthWrite: false
                })
            );
            ringGroup.add(mesh);
        }
        this.skyRings = ringGroup;
        this.scene.add(ringGroup);

        // Lunes en arrière-plan
        const titan = new THREE.Mesh(
            new THREE.SphereGeometry(9, 24, 24),
            new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.85 })
        );
        titan.position.set(-72, 34, -95);
        this.scene.add(titan);

        const enceladus = new THREE.Mesh(
            new THREE.SphereGeometry(4.5, 20, 20),
            new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x0284c7, emissiveIntensity: 0.25, roughness: 0.3 })
        );
        enceladus.position.set(68, 26, -85);
        this.scene.add(enceladus);

        // Bandes atmosphériques dorées au sol
        const bandMat = new THREE.MeshBasicMaterial({
            color: 0xfef3c7,
            transparent: true,
            opacity: 0.14,
            depthWrite: false
        });
        for (let z = -36; z <= 36; z += 12) {
            const band = new THREE.Mesh(new THREE.PlaneGeometry(this.arenaHalfSize * 1.95, 3.2), bandMat);
            band.rotation.x = -Math.PI / 2;
            band.position.set(0, 0.015, z);
            this.scene.add(band);
        }
    }

    setupMonoliths() {
        const pillarMat = new THREE.MeshStandardMaterial({
            color: 0x451a03,
            metalness: 0.45,
            roughness: 0.45
        });
        const crystalMat = new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            emissive: 0xd97706,
            emissiveIntensity: 0.55,
            roughness: 0.2
        });

        const spots = [
            [-16, 14, 2.0],
            [16, -15, 2.2],
            [22, 20, 1.9],
            [-20, -6, 2.1],
            [4, 24, 1.8],
            [-6, -24, 2.0]
        ];

        for (let idx = 0; idx < spots.length; idx++) {
            const [mx, mz, radius] = spots[idx];
            if (Math.hypot(mx - this.basePos.x, mz - this.basePos.z) < this.safeShipDistance + radius) continue;

            const group = new THREE.Group();
            group.position.set(mx, 0, mz);

            const base = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.85, radius, 1.4, 8), pillarMat);
            base.position.y = 0.7;
            base.castShadow = base.receiveShadow = true;
            group.add(base);

            const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 0.72, 0), crystalMat);
            crystal.position.y = 2.6;
            crystal.scale.set(0.85, 1.65, 0.85);
            crystal.castShadow = true;
            group.add(crystal);

            const halo = new THREE.Mesh(
                new THREE.TorusGeometry(radius * 0.95, 0.06, 8, 24),
                new THREE.MeshBasicMaterial({ color: 0xfde047 })
            );
            halo.rotation.x = Math.PI / 2;
            halo.position.y = 2.6;
            group.add(halo);

            this.scene.add(group);
            this.floatingMonoliths.push({
                x: mx,
                z: mz,
                radius: radius * 0.95,
                height: 4.2,
                crystal,
                halo,
                phase: idx * 1.4
            });
        }
    }

    pushInitialItemsOutOfMonoliths() {
        if (!this.floatingMonoliths.length) return;
        const limit = this.arenaHalfSize - 1.2;

        for (let i = 0; i < this.itemConfig.count; i++) {
            if (!this.active[i]) continue;
            let x = this.posX[i];
            let z = this.posZ[i];
            const r = this.radiusArr[i];
            let moved = false;

            for (const m of this.floatingMonoliths) {
                const dx = x - m.x;
                const dz = z - m.z;
                const minD = m.radius + r + 0.15;
                const dSq = dx * dx + dz * dz;
                if (dSq < minD * minD) {
                    const d = Math.sqrt(dSq) || 0.001;
                    const nx = dSq > 0.0001 ? dx / d : Math.cos(i);
                    const nz = dSq > 0.0001 ? dz / d : Math.sin(i);
                    x = Math.max(-limit, Math.min(limit, m.x + nx * minD));
                    z = Math.max(-limit, Math.min(limit, m.z + nz * minD));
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

    setupWindStreams() {
        // Tourbillons dorés qui font légèrement léviter et tourner les minerais proches
        const vortexSpots = [
            [-8, 18],
            [20, 4],
            [6, -18]
        ];

        vortexSpots.forEach(([vx, vz], idx) => {
            const group = new THREE.Group();
            group.position.set(vx, 0.05, vz);

            const outerRing = new THREE.Mesh(
                new THREE.RingGeometry(3.6, 4.1, 36),
                new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
            );
            outerRing.rotation.x = -Math.PI / 2;
            group.add(outerRing);

            const innerRing = new THREE.Mesh(
                new THREE.RingGeometry(1.6, 2.1, 32),
                new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
            );
            innerRing.rotation.x = -Math.PI / 2;
            innerRing.position.y = 0.02;
            group.add(innerRing);

            this.scene.add(group);
            this.windStreams.push({
                x: vx,
                z: vz,
                radius: 4.1,
                outerRing,
                innerRing,
                phase: idx * 2.0
            });
        });
    }

    activateRingHarmony(animate = true) {
        this.harmonyActive = true;
        if (animate) {
            this.harmonyProgress = 0.01;
            const colors = [0xfacc15, 0x38bdf8, 0xfde047, 0xffffff];
            const geo = new THREE.OctahedronGeometry(0.28, 0);
            for (let i = 0; i < 100; i++) {
                const mat = new THREE.MeshBasicMaterial({
                    color: colors[i % colors.length],
                    transparent: true,
                    opacity: 1
                });
                const mesh = new THREE.Mesh(geo, mat);
                const angle = Math.random() * Math.PI * 2;
                const radius = Math.random() * (this.arenaHalfSize - 4);
                mesh.position.set(Math.cos(angle) * radius, 0.6 + Math.random() * 1.5, Math.sin(angle) * radius);
                this.scene.add(mesh);

                this.celebrationParticles.push({
                    mesh,
                    vx: (Math.random() - 0.5) * 9,
                    vy: 8 + Math.random() * 10,
                    vz: (Math.random() - 0.5) * 9,
                    rotSpeed: 5 + Math.random() * 6,
                    life: 0,
                    maxLife: 2.0 + Math.random() * 0.9
                });
            }
        } else {
            this.harmonyProgress = 1;
        }
    }

    spawnItems(forceFresh = false) {
        super.spawnItems(forceFresh);
        if (forceFresh) {
            this.harmonyActive = false;
            this.harmonyProgress = 0;
        } else if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.activateRingHarmony?.(false);
        }
    }

    onPlanetUpdate(frameDt) {
        this.saturnTime += frameDt;

        if (this.skyRings) {
            this.skyRings.rotation.z = -0.22 + Math.sin(this.saturnTime * 0.25) * 0.04;
        }

        if (this.harmonyActive && this.harmonyProgress < 1) {
            this.harmonyProgress = Math.min(1, this.harmonyProgress + frameDt * 0.6);
        }

        for (const m of this.floatingMonoliths) {
            m.crystal.rotation.y += frameDt * (this.harmonyActive ? 2.6 : 1.1);
            m.crystal.position.y = 2.6 + Math.sin(this.saturnTime * 2.2 + m.phase) * 0.25;
            m.halo.rotation.z += frameDt * 1.8;
            if (this.harmonyActive) {
                m.halo.scale.setScalar(1 + Math.sin(this.saturnTime * 4 + m.phase) * 0.15);
            }
        }

        for (const w of this.windStreams) {
            w.outerRing.rotation.z += frameDt * 1.8;
            w.innerRing.rotation.z -= frameDt * 2.8;
        }

        for (let i = this.celebrationParticles.length - 1; i >= 0; i--) {
            const p = this.celebrationParticles[i];
            p.life += frameDt;
            p.vy -= 12 * frameDt;
            p.mesh.position.x += p.vx * frameDt;
            p.mesh.position.y += p.vy * frameDt;
            p.mesh.position.z += p.vz * frameDt;
            p.mesh.rotation.x += p.rotSpeed * frameDt;
            p.mesh.rotation.y += p.rotSpeed * frameDt;
            p.mesh.material.opacity = Math.max(0, 1 - p.life / p.maxLife);

            if (p.life >= p.maxLife) {
                this.scene.remove(p.mesh);
                p.mesh.material.dispose();
                this.celebrationParticles.splice(i, 1);
            }
        }
    }

    onStepItemPhysics(i, dt, x, y, z, vx, vy, vz, r) {
        // Effet vortex doux des courants de Saturne
        for (let w = 0; w < this.windStreams.length; w++) {
            const stream = this.windStreams[w];
            const dx = stream.x - x;
            const dz = stream.z - z;
            const dSq = dx * dx + dz * dz;
            if (dSq < stream.radius * stream.radius && y < 3.2) {
                const dist = Math.sqrt(dSq) || 0.001;
                const nx = dx / dist;
                const nz = dz / dist;
                const factor = 1 - dist / stream.radius;
                vy += (14 + factor * 10) * dt;
                vx += (-nz * 11 * factor + nx * 3) * dt;
                vz += (nx * 11 * factor + nz * 3) * dt;
            }
        }

        // Collisions avec les monolithes
        for (let k = 0; k < this.floatingMonoliths.length; k++) {
            const m = this.floatingMonoliths[k];
            if (y - r >= m.height) continue;

            const dx = x - m.x;
            const dz = z - m.z;
            const minDist = m.radius + r;
            const dSq = dx * dx + dz * dz;

            if (dSq < minDist * minDist) {
                const dist = Math.sqrt(dSq) || 0.001;
                const nx = dSq > 0.0001 ? dx / dist : 1;
                const nz = dSq > 0.0001 ? dz / dist : 0;
                x = m.x + nx * minDist;
                z = m.z + nz * minDist;

                const vn = vx * nx + vz * nz;
                if (vn < 0) {
                    vx -= 1.45 * vn * nx;
                    vz -= 1.45 * vn * nz;
                }
            }
        }

        return { x, y, z, vx, vy, vz };
    }

    onPlanetPhysicsPostStep(dt, playerState) {
        const pRad = playerState.bodyRadius || 1.45;
        for (let k = 0; k < this.floatingMonoliths.length; k++) {
            const m = this.floatingMonoliths[k];
            const dx = playerState.pos.x - m.x;
            const dz = playerState.pos.z - m.z;
            const minDist = m.radius + pRad;
            const dSq = dx * dx + dz * dz;

            if (dSq < minDist * minDist) {
                const dist = Math.sqrt(dSq) || 0.001;
                const nx = dSq > 0.0001 ? dx / dist : 1;
                const nz = dSq > 0.0001 ? dz / dist : 0;

                playerState.pos.x = m.x + nx * minDist;
                playerState.pos.z = m.z + nz * minDist;

                const vn = playerState.vel.x * nx + playerState.vel.z * nz;
                if (vn < 0) {
                    playerState.vel.x -= 1.15 * vn * nx;
                    playerState.vel.z -= 1.15 * vn * nz;
                }
            }
        }
    }
}