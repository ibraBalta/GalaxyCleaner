import * as THREE from 'three';

export class MarsColony {
    constructor(scene, arenaHalfSize, basePos, baseRadius, rocks) {
        this.scene = scene;
        this.arenaHalfSize = arenaHalfSize;
        this.basePos = basePos;
        this.baseRadius = baseRadius;
        this.rocks = rocks;

        this.active = false;
        this.growth = 0;
        this.group = new THREE.Group();
        this.group.visible = false;
        this.scene.add(this.group);

        this.martians = [];
        this.domes = [];

        this.setupCivilization();
    }

    getDomeCeilingAt(hx, hz, scale, mx, mz) {
        const domeRadius = 2.55 * scale;
        const dx = mx - hx;
        const dz = mz - hz;
        const distSq = dx * dx + dz * dz;
        const rSq = domeRadius * domeRadius;
        if (distSq >= rSq) return null;
        const domeBaseY = 0.32 * scale;
        const h = Math.sqrt(rSq - distSq);
        return domeBaseY + h;
    }

    computeMartianMaxJump(mx, mz) {
        const defaultJump = 0.55;
        const martianHeight = 1.85;
        let maxAllowedJump = defaultJump;

        for (const d of this.domes) {
            const hx = d.mesh.position.x;
            const hz = d.mesh.position.z;
            const ceiling = this.getDomeCeilingAt(hx, hz, d.targetScale, mx, mz);
            if (ceiling !== null) {
                const safeJump = Math.max(0, ceiling - martianHeight - 0.08);
                maxAllowedJump = Math.min(maxAllowedJump, safeJump);
            }
        }
        return maxAllowedJump;
    }

    getSafeMartianSpot(mx, mz, shipSafeRadius) {
        let x = mx;
        let z = mz;
        const minMartianR = 0.55;

        for (const d of this.domes) {
            const hx = d.mesh.position.x;
            const hz = d.mesh.position.z;
            const clearR = 2.55 * d.targetScale + minMartianR;
            const dx = x - hx;
            const dz = z - hz;
            const dist = Math.hypot(dx, dz);
            if (dist < clearR) {
                const ang = dist > 0.001 ? Math.atan2(dz, dx) : Math.atan2(z - this.basePos.z, x - this.basePos.x);
                x = hx + Math.cos(ang) * clearR;
                z = hz + Math.sin(ang) * clearR;
            }
        }

        for (const rock of this.rocks) {
            const clearR = rock.radius + minMartianR;
            const dx = x - rock.x;
            const dz = z - rock.z;
            const dist = Math.hypot(dx, dz);
            if (dist < clearR) {
                const ang = dist > 0.001 ? Math.atan2(dz, dx) : 0;
                x = rock.x + Math.cos(ang) * clearR;
                z = rock.z + Math.sin(ang) * clearR;
            }
        }

        const sdx = x - this.basePos.x;
        const sdz = z - this.basePos.z;
        const sDist = Math.hypot(sdx, sdz);
        if (sDist < shipSafeRadius) {
            const ang = sDist > 0.001 ? Math.atan2(sdz, sdx) : 0.4;
            x = this.basePos.x + Math.cos(ang) * shipSafeRadius;
            z = this.basePos.z + Math.sin(ang) * shipSafeRadius;
        }

        const limit = (this.arenaHalfSize || 42) - 2.0;
        x = Math.max(-limit, Math.min(limit, x));
        z = Math.max(-limit, Math.min(limit, z));
        return [x, z];
    }

    setupCivilization() {
        const half = this.arenaHalfSize || 42;
        const southClearEdge = half - 8.0;

        const domeGlassMat = new THREE.MeshPhysicalMaterial({
            color: 0x7dd3fc,
            emissive: 0x0369a1,
            emissiveIntensity: 0.25,
            transparent: true,
            opacity: 0.48,
            roughness: 0.12
        });
        const houseWallMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.35 });
        const roofAccentMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
        const neonCyanMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        const grassMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 });

        const nearHouseDist = (this.baseRadius || 4.5) + 4.8;
        const nearHouseX = this.basePos.x + nearHouseDist * 0.78;
        const nearHouseZ = this.basePos.z + nearHouseDist * 0.62;

        const houseSpots = [
            [nearHouseX, nearHouseZ, 0.95, Math.atan2(this.basePos.x - nearHouseX, this.basePos.z - nearHouseZ)],
            [14, 14, 1.15, -0.6],
            [28, -2, 1.0, -1.2],
            [-26, 18, 1.1, 0.7],
            [2, -32, 1.05, 0.2],
            [26, 22, 0.95, -2.2],
            [52, -16, 1.35, -1.5],
            [52, 14, 1.35, -1.7],
            [-12, -52, 1.4, 0.1],
            [20, -52, 1.3, -0.2]
        ];

        for (const [hx, hz, scale, rotY] of houseSpots) {
            if (hz + 4.5 * scale > southClearEdge) continue;

            const house = new THREE.Group();
            house.position.set(hx, 0, hz);
            house.rotation.y = rotY;

            const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.35, 24), houseWallMat);
            base.position.y = 0.175;
            base.receiveShadow = true;
            house.add(base);

            const lawn = new THREE.Mesh(new THREE.CircleGeometry(2.45, 24), grassMat);
            lawn.rotation.x = -Math.PI / 2;
            lawn.position.y = 0.36;
            house.add(lawn);

            const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 1.35, 16), houseWallMat);
            pod.position.y = 1.0;
            pod.castShadow = true;
            house.add(pod);

            const cap = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), roofAccentMat);
            cap.position.y = 1.65;
            house.add(cap);

            const door = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.95, 0.9), houseWallMat);
            door.position.set(0, 0.8, 1.45);
            house.add(door);

            const doorGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.65), neonCyanMat);
            doorGlow.position.set(0, 0.8, 1.91);
            house.add(doorGlow);

            const dome = new THREE.Mesh(
                new THREE.SphereGeometry(2.55, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
                domeGlassMat
            );
            dome.position.y = 0.32;
            house.add(dome);

            const ring = new THREE.Mesh(new THREE.TorusGeometry(2.58, 0.08, 8, 32), neonCyanMat);
            ring.rotation.x = Math.PI / 2;
            ring.position.y = 0.36;
            house.add(ring);

            this.group.add(house);
            this.domes.push({ mesh: house, targetScale: scale });
        }

        const skinColors = [0x4ade80, 0x2dd4bf, 0xa3e635, 0x38bdf8];
        const suitMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 });
        const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const eyePupil = new THREE.MeshBasicMaterial({ color: 0x0f172a });

        const shipSafeRadius = (this.baseRadius || 8.0) + 3.2;
        const nearShipAngles = [0.2, 1.05, 1.9, 4.45, 5.3, 5.95];
        const nearShipSpots = nearShipAngles
            .map((ang, i) => {
                const dist = shipSafeRadius + (i % 2) * 1.4;
                const sx = this.basePos.x + Math.cos(ang) * dist;
                const sz = this.basePos.z + Math.sin(ang) * dist;
                if (sx < this.basePos.x && sz < this.basePos.z) return null;
                return [sx, sz];
            })
            .filter(Boolean);

        const rawMartianSpots = [
            ...nearShipSpots,
            [9.5, 12.5], [18.5, 11.5], [12.0, 19.5],
            [23.5, -5.5], [24.0, 2.5],
            [-21.5, 16.5], [-30.5, 16.0],
            [0, -27], [6, -29],
            [22.5, 19.0], [-8, 22], [19, 7.5]
        ];

        const martianSpots = rawMartianSpots.map(([mx, mz]) => this.getSafeMartianSpot(mx, mz, shipSafeRadius));

        martianSpots.forEach(([mx, mz], idx) => {
            if (mz > southClearEdge) return;

            const skinMat = new THREE.MeshStandardMaterial({
                color: skinColors[idx % skinColors.length],
                roughness: 0.45
            });

            const martian = new THREE.Group();
            martian.position.set(mx, 0, mz);
            martian.rotation.y = Math.atan2(this.basePos.x - mx, this.basePos.z - mz);

            const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.72, 12), suitMat);
            body.position.y = 0.56;
            body.castShadow = true;
            martian.add(body);

            for (const lx of [-0.14, 0.14]) {
                const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.32, 8), suitMat);
                leg.position.set(lx, 0.16, 0);
                martian.add(leg);
            }

            const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 14), skinMat);
            head.scale.set(1.12, 0.95, 1.0);
            head.position.y = 1.18;
            head.castShadow = true;
            martian.add(head);

            for (const ex of [-0.13, 0.13]) {
                const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), eyeWhite);
                eye.position.set(ex, 1.2, 0.31);
                martian.add(eye);

                const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyePupil);
                pupil.position.set(ex, 1.2, 0.38);
                martian.add(pupil);

                const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.28, 6), skinMat);
                stalk.position.set(ex * 1.2, 1.62, 0);
                stalk.rotation.z = ex > 0 ? -0.25 : 0.25;
                martian.add(stalk);

                const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), neonCyanMat);
                tip.position.set(ex * 1.45, 1.76, 0);
                martian.add(tip);
            }

            const leftArmPivot = new THREE.Group();
            leftArmPivot.position.set(-0.34, 0.82, 0);
            const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.45, 8), skinMat);
            leftArm.position.y = -0.18;
            leftArmPivot.add(leftArm);
            martian.add(leftArmPivot);

            const rightArmPivot = new THREE.Group();
            rightArmPivot.position.set(0.34, 0.82, 0);
            const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.45, 8), skinMat);
            rightArm.position.y = -0.18;
            rightArmPivot.add(rightArm);
            martian.add(rightArmPivot);

            this.group.add(martian);
            this.martians.push({
                group: martian,
                leftArm: leftArmPivot,
                rightArm: rightArmPivot,
                baseX: mx,
                baseZ: mz,
                phase: idx * 0.95,
                jumpSpeed: 4.5 + (idx % 3) * 0.8,
                maxJump: this.computeMartianMaxJump(mx, mz)
            });
        });
    }

    updateScale(growth) {
        const g = Math.max(0.001, growth);
        for (let i = 0; i < this.domes.length; i++) {
            const d = this.domes[i];
            const stagger = Math.min(1, Math.max(0, g * 1.25 - (i / this.domes.length) * 0.25));
            const ease = 1 - Math.pow(1 - stagger, 3);
            d.mesh.scale.setScalar(d.targetScale * ease);
        }
        for (let i = 0; i < this.martians.length; i++) {
            const m = this.martians[i];
            const stagger = Math.min(1, Math.max(0, g * 1.3 - (i / this.martians.length) * 0.3));
            const ease = 1 - Math.pow(1 - stagger, 3);
            m.group.scale.setScalar(ease);
        }
    }

    spawn(animate = true) {
        this.active = true;
        this.group.visible = true;
        if (animate) {
            this.growth = 0.01;
            this.updateScale(this.growth);
        } else {
            this.growth = 1;
            this.updateScale(1);
        }
    }

    reset() {
        this.active = false;
        this.growth = 0;
        this.group.visible = false;
    }

    update(frameDt, ufoTime) {
        if (!this.active) return;

        if (this.growth < 1) {
            this.growth = Math.min(1, this.growth + frameDt * 0.75);
            this.updateScale(this.growth);
        }

        for (const m of this.martians) {
            const jumpWave = Math.abs(Math.sin(ufoTime * m.jumpSpeed + m.phase));
            m.group.position.y = jumpWave * m.maxJump;
            m.group.position.x = m.baseX + Math.cos(ufoTime * 1.4 + m.phase) * 0.25;
            m.group.position.z = m.baseZ + Math.sin(ufoTime * 1.4 + m.phase) * 0.25;
            m.group.rotation.y += frameDt * 0.8;

            const wave = Math.sin(ufoTime * 9 + m.phase) * 0.35;
            m.leftArm.rotation.z = -2.5 + wave;
            m.rightArm.rotation.z = 2.5 - wave;
        }
    }
}
