import * as THREE from 'three';

function createUFOMesh(scene) {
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

    scene.add(ufoGroup);
    return { ufoGroup, craft, spinnerRing, beamOuter, beamInner, groundHalo, groundPulse };
}

export class MarsUfoFleet {
    constructor(scene, arenaHalfSize, basePos, baseRadius, safeShipDistance, itemCount) {
        this.scene = scene;
        this.arenaHalfSize = arenaHalfSize;
        this.basePos = basePos;
        this.baseRadius = baseRadius;
        this.safeShipDistance = safeShipDistance;
        this.ufos = [];
        this.ejectCooldown = new Float32Array(itemCount);

        this.setup();
    }

    pickRandomTarget(currentX, currentZ, ufoRadius = 4.35) {
        const limit = this.arenaHalfSize - 7.5;
        const minShipClear = this.safeShipDistance + ufoRadius + 2.0;
        for (let attempt = 0; attempt < 40; attempt++) {
            const tx = (Math.random() * 2 - 1) * limit;
            const tz = (Math.random() * 2 - 1) * limit;
            if (Math.hypot(tx - this.basePos.x, tz - this.basePos.z) < minShipClear) continue;
            if (Math.hypot(tx - currentX, tz - currentZ) < 14) continue;
            return { x: tx, z: tz };
        }
        const fallbackAngle = Math.random() * Math.PI * 2;
        return {
            x: Math.max(-limit, Math.min(limit, this.basePos.x + Math.cos(fallbackAngle) * (minShipClear + 4))),
            z: Math.max(-limit, Math.min(limit, this.basePos.z + Math.sin(fallbackAngle) * (minShipClear + 4)))
        };
    }

    setup() {
        const startSpots = [
            [-10, 14],
            [18, 10],
            [12, -22]
        ];

        for (let idx = 0; idx < startSpots.length; idx++) {
            const [sx, sz] = startSpots[idx];
            const parts = createUFOMesh(this.scene);
            parts.ufoGroup.position.set(sx, 0, sz);

            const radius = 4.35;
            const target = this.pickRandomTarget(sx, sz, radius);
            this.ufos.push({
                ...parts,
                x: sx,
                z: sz,
                vx: 0,
                vz: 0,
                craftY: 7.4,
                targetX: target.x,
                targetZ: target.z,
                radius,
                speed: 4.2 + idx * 0.55,
                phase: idx * 2.1,
                pauseTimer: 0
            });
        }
    }

    update(frameDt, ufoTime) {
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
                    const next = this.pickRandomTarget(ufo.x, ufo.z, ufo.radius);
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
                const next = this.pickRandomTarget(ufo.x, ufo.z, ufo.radius);
                ufo.targetX = next.x;
                ufo.targetZ = next.z;
            }

            ufo.ufoGroup.position.set(ufo.x, 0, ufo.z);

            const hoverY = 7.4 + Math.sin(ufoTime * 2.2 + ufo.phase) * 0.35;
            ufo.craftY = hoverY;
            ufo.craft.position.y = hoverY;
            ufo.craft.rotation.z = THREE.MathUtils.lerp(ufo.craft.rotation.z, -ufo.vx * 0.045, frameDt * 5);
            ufo.craft.rotation.x = THREE.MathUtils.lerp(ufo.craft.rotation.x, ufo.vz * 0.045, frameDt * 5);
            ufo.spinnerRing.rotation.y += frameDt * 3.2;

            const pulse = 0.5 + 0.5 * Math.sin(ufoTime * 3.5 + ufo.phase);
            ufo.beamOuter.material.opacity = 0.12 + pulse * 0.08;
            ufo.beamInner.material.opacity = 0.18 + pulse * 0.14;
            ufo.groundHalo.rotation.z += frameDt * 1.5;
            const wave = (ufoTime * 0.85 + ufo.phase) % 1;
            ufo.groundPulse.scale.setScalar(0.35 + wave * 0.72);
            ufo.groundPulse.material.opacity = (1 - wave) * 0.35;
        }
    }

    applyTractorBeam(i, dt, x, y, z, vx, vy, vz, r) {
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
                    vz += (nzToUfo * 14 * factor + nxToUfo * 7) * dt;
                }
            }
        }
        return { x, y, z, vx, vy, vz };
    }
}
