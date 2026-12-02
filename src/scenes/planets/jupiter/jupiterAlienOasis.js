import * as THREE from 'three';

function createAlienFrondGeometry() {
    const positions = [];
    const bladeCount = 4;

    for (let b = 0; b < bladeCount; b++) {
        const angle = (b / bladeCount) * Math.PI * 2 + 0.35;
        const dirX = Math.cos(angle);
        const dirZ = Math.sin(angle);
        const perpX = -dirZ;
        const perpZ = dirX;

        const baseR = 0.06;
        const baseY = 1.28;

        const midR = 0.54;
        const midY = 1.54;
        const halfW = 0.25;

        const tipR = 1.15;
        const tipY = 1.18;

        const bx = dirX * baseR;
        const bz = dirZ * baseR;

        const lx = dirX * midR - perpX * halfW;
        const lz = dirZ * midR - perpZ * halfW;

        const rx = dirX * midR + perpX * halfW;
        const rz = dirZ * midR + perpZ * halfW;

        const tx = dirX * tipR;
        const tz = dirZ * tipR;

        positions.push(bx, baseY, bz, rx, midY, rz, lx, midY, lz);
        positions.push(lx, midY, lz, rx, midY, rz, tx, tipY, tz);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    return geo;
}

function createAlienSproutsGeometry() {
    const positions = [];
    const shoots = [
        { angle: 0.3, tilt: 0.36, height: 0.86, radius: 0.12 },
        { angle: 2.4, tilt: 0.42, height: 0.74, radius: 0.11 },
        { angle: 4.5, tilt: 0.34, height: 0.92, radius: 0.12 }
    ];

    for (const s of shoots) {
        const dx = Math.cos(s.angle);
        const dz = Math.sin(s.angle);
        const px = -dz;
        const pz = dx;

        const ox = dx * 0.12;
        const oz = dz * 0.12;
        const tx = ox + dx * s.tilt;
        const ty = s.height;
        const tz = oz + dz * s.tilt;

        const r = s.radius;
        const c0 = [ox + dx * r, 0, oz + dz * r];
        const c1 = [ox + px * r, 0, oz + pz * r];
        const c2 = [ox - dx * r, 0, oz - dz * r];
        const c3 = [ox - px * r, 0, oz - pz * r];
        const tip = [tx, ty, tz];

        positions.push(...c0, ...c1, ...tip);
        positions.push(...c1, ...c2, ...tip);
        positions.push(...c2, ...c3, ...tip);
        positions.push(...c3, ...c0, ...tip);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    return geo;
}

export class JupiterAlienOasis {
    constructor(scene, arenaHalfSize, basePos, baseRadius, arenaMaterial = null) {
        this.scene = scene;
        this.arenaHalfSize = arenaHalfSize;
        this.basePos = basePos;
        this.baseRadius = baseRadius;
        this.arenaMaterial = arenaMaterial;

        this.active = false;
        this.growth = 0;
        this.spots = [];
        this.maxDist = arenaHalfSize * 1.42;
        this.dummy = new THREE.Object3D();

        this.setupMeshes();
        this.setupSpores();
        this.setupMartianFarmer();
    }

    setupMeshes() {
        const limit = this.arenaHalfSize - 2.3;
        const pathClearance = 5.65;
        const baseClearance = this.baseRadius + 3.4;
        const step = 3.15;
        const spots = [];

        for (let z = -limit; z <= limit; z += step) {
            if (Math.abs(z) < pathClearance) continue;

            for (let x = -limit; x <= limit; x += step) {
                if (Math.abs(x) < pathClearance) continue;

                const distFromBase = Math.hypot(x - this.basePos.x, z - this.basePos.z);
                if (distFromBase < baseClearance) continue;

                const jx = x + Math.sin(x * 12.9898 + z * 78.233) * 0.72;
                const jz = z + Math.cos(x * 45.164 + z * 19.19) * 0.72;

                if (Math.abs(jx) < pathClearance || Math.abs(jz) < pathClearance) continue;
                if (Math.abs(jx) > limit || Math.abs(jz) > limit) continue;

                const scale = 0.8 + ((Math.abs(Math.sin(x * 2.7 + z * 1.9)) * 100) % 45) / 100;
                const rot = (x * 1.7 + z * 0.9) % (Math.PI * 2);
                const phase = (Math.abs(x * 0.43 + z * 0.61)) % (Math.PI * 2);

                spots.push({
                    x: jx,
                    z: jz,
                    scale,
                    rot,
                    phase,
                    dist: distFromBase
                });
            }
        }

        this.spots = spots;
        const count = spots.length;

        const stalkGeo = new THREE.CylinderGeometry(0.055, 0.15, 2.15, 6);
        stalkGeo.translate(0, 1.075, 0);
        const stalkMat = new THREE.MeshStandardMaterial({
            color: 0x0f766e,
            roughness: 0.68,
            metalness: 0.1
        });

        const frondGeo = createAlienFrondGeometry();
        const frondMat = new THREE.MeshStandardMaterial({
            color: 0x14b8a6,
            emissive: 0x0d9488,
            emissiveIntensity: 0.24,
            roughness: 0.55,
            side: THREE.DoubleSide
        });

        const sproutGeo = createAlienSproutsGeometry();
        const sproutMat = new THREE.MeshStandardMaterial({
            color: 0x34d399,
            emissive: 0x059669,
            emissiveIntensity: 0.28,
            roughness: 0.5
        });

        const bulbGeo = new THREE.OctahedronGeometry(0.24, 1);
        bulbGeo.translate(0, 2.32, 0);
        const bulbMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.38,
            roughness: 0.28,
            metalness: 0.15
        });

        this.stalkMesh = new THREE.InstancedMesh(stalkGeo, stalkMat, count);
        this.frondMesh = new THREE.InstancedMesh(frondGeo, frondMat, count);
        this.sproutMesh = new THREE.InstancedMesh(sproutGeo, sproutMat, count);
        this.bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, count);

        const palette = [
            new THREE.Color(0xfbbf24),
            new THREE.Color(0x38bdf8),
            new THREE.Color(0x34d399)
        ];
        for (let i = 0; i < count; i++) {
            const c = i % 5 === 0 ? palette[2] : i % 2 === 0 ? palette[0] : palette[1];
            this.bulbMesh.setColorAt(i, c);
        }
        if (this.bulbMesh.instanceColor) {
            this.bulbMesh.instanceColor.needsUpdate = true;
        }

        this.meshes = [this.stalkMesh, this.frondMesh, this.sproutMesh, this.bulbMesh];
        for (const m of this.meshes) {
            m.visible = false;
            m.castShadow = false;
            m.receiveShadow = false;
            m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            this.scene.add(m);
        }
    }

    setupSpores() {
        const sporeCount = 340;
        const positions = new Float32Array(sporeCount * 3);
        const colors = new Float32Array(sporeCount * 3);
        this.sporeBaseY = new Float32Array(sporeCount);
        this.sporePhase = new Float32Array(sporeCount);

        const limit = this.arenaHalfSize - 2.0;
        const cGold = new THREE.Color(0xfef08a);
        const cCyan = new THREE.Color(0x7dd3fc);

        let placed = 0;
        let attempts = 0;
        while (placed < sporeCount && attempts < sporeCount * 10) {
            attempts++;
            const sx = (Math.sin(attempts * 17.13) * 0.5 + 0.5) * 2 - 1;
            const sz = (Math.cos(attempts * 31.71) * 0.5 + 0.5) * 2 - 1;
            const x = sx * limit;
            const z = sz * limit;

            if (Math.abs(x) < 4.5 || Math.abs(z) < 4.5) continue;
            if (Math.hypot(x - this.basePos.x, z - this.basePos.z) < this.baseRadius + 2.0) continue;

            const y = 0.7 + ((attempts * 0.37) % 3.6);
            positions[placed * 3] = x;
            positions[placed * 3 + 1] = y;
            positions[placed * 3 + 2] = z;

            this.sporeBaseY[placed] = y;
            this.sporePhase[placed] = (attempts * 1.13) % (Math.PI * 2);

            const col = placed % 2 === 0 ? cGold : cCyan;
            colors[placed * 3] = col.r;
            colors[placed * 3 + 1] = col.g;
            colors[placed * 3 + 2] = col.b;
            placed++;
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        this.sporeMat = new THREE.PointsMaterial({
            size: 0.26,
            vertexColors: true,
            transparent: true,
            opacity: 0,
            depthWrite: false
        });

        this.spores = new THREE.Points(geo, this.sporeMat);
        this.spores.visible = false;
        this.scene.add(this.spores);
    }

    setupMartianFarmer() {
        // Sur le chemin du nord (-Z), juste au nord de la zone du vaisseau, orienté vers le bas (+Z)
        const farmerX = this.basePos.x - 0.85;
        const farmerZ = this.basePos.z - (this.baseRadius + 3.2);

        this.farmerRoot = new THREE.Group();
        this.farmerRoot.position.set(farmerX, 0.04, farmerZ);
        this.farmerRoot.rotation.y = 0;
        this.farmerRoot.visible = false;
        this.scene.add(this.farmerRoot);

        this.farmerCharacter = new THREE.Group();
        this.farmerRoot.add(this.farmerCharacter);

        const skinMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.45 });
        const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.72 });
        const denimMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.65 });
        const bootMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 });
        const buttonMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.6, roughness: 0.3 });
        const strawMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.78 });
        const hatRibbonMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 });
        const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const eyePupil = new THREE.MeshBasicMaterial({ color: 0x0f172a });
        const neonCyanMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

        for (const lx of [-0.14, 0.14]) {
            const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.24), bootMat);
            boot.position.set(lx, 0.06, 0.03);
            this.farmerCharacter.add(boot);

            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.24, 10), denimMat);
            leg.position.set(lx, 0.22, 0);
            this.farmerCharacter.add(leg);
        }

        const shirt = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.34, 0.7, 14), shirtMat);
        shirt.position.y = 0.62;
        shirt.castShadow = true;
        this.farmerCharacter.add(shirt);

        const overallsBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.34, 14), denimMat);
        overallsBottom.position.y = 0.44;
        this.farmerCharacter.add(overallsBottom);

        const bib = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.1), denimMat);
        bib.position.set(0, 0.72, 0.26);
        this.farmerCharacter.add(bib);

        for (const sx of [-0.12, 0.12]) {
            const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.46), denimMat);
            strap.position.set(sx, 0.82, 0.04);
            this.farmerCharacter.add(strap);

            const button = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), buttonMat);
            button.position.set(sx, 0.82, 0.31);
            this.farmerCharacter.add(button);
        }

        this.farmerHead = new THREE.Group();
        this.farmerHead.position.y = 1.22;
        this.farmerCharacter.add(this.farmerHead);

        const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 16), skinMat);
        headMesh.scale.set(1.12, 0.95, 1.0);
        headMesh.castShadow = true;
        this.farmerHead.add(headMesh);

        for (const ex of [-0.13, 0.13]) {
            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 12), eyeWhite);
            eye.position.set(ex, 0.03, 0.31);
            this.farmerHead.add(eye);

            const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 10), eyePupil);
            pupil.position.set(ex, 0.03, 0.38);
            this.farmerHead.add(pupil);

            const sideSign = ex > 0 ? 1 : -1;
            const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.34, 6), skinMat);
            stalk.position.set(ex * 1.45, 0.42, 0);
            stalk.rotation.z = -sideSign * 0.42;
            this.farmerHead.add(stalk);

            const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), neonCyanMat);
            tip.position.set(ex * 1.95, 0.57, 0);
            this.farmerHead.add(tip);
        }

        const hatGroup = new THREE.Group();
        hatGroup.position.set(0, 0.27, -0.02);
        hatGroup.rotation.x = -0.15;

        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.68, 0.045, 24), strawMat);
        hatGroup.add(brim);

        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.26, 20), strawMat);
        crown.position.y = 0.14;
        hatGroup.add(crown);

        const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.345, 0.355, 0.06, 20), hatRibbonMat);
        ribbon.position.y = 0.05;
        hatGroup.add(ribbon);

        this.farmerHead.add(hatGroup);

        // Bras gauche (tient la fourche inclinée vers l'extérieur pour éviter le chapeau)
        this.farmerLeftArm = new THREE.Group();
        this.farmerLeftArm.position.set(-0.34, 0.86, 0);
        const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.44, 8), skinMat);
        leftArm.position.y = -0.18;
        this.farmerLeftArm.add(leftArm);

        const shaftMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
        const tineMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.25 });
        const pitchfork = new THREE.Group();
        pitchfork.position.set(-0.06, -0.36, 0.14);
        pitchfork.rotation.z = 0.34;
        pitchfork.rotation.x = 0.38;

        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.35, 8), shaftMat);
        shaft.position.y = 0.35;
        pitchfork.add(shaft);

        const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.04), tineMat);
        crossbar.position.y = 1.02;
        pitchfork.add(crossbar);

        for (const tx of [-0.11, 0, 0.11]) {
            const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.28, 6), tineMat);
            tine.position.set(tx, 1.16, 0);
            pitchfork.add(tine);
        }
        this.farmerLeftArm.add(pitchfork);
        this.farmerCharacter.add(this.farmerLeftArm);

        // Bras droit (salue le joueur)
        this.farmerRightArm = new THREE.Group();
        this.farmerRightArm.position.set(0.34, 0.86, 0);
        const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.44, 8), skinMat);
        rightArm.position.y = -0.18;
        this.farmerRightArm.add(rightArm);
        this.farmerCharacter.add(this.farmerRightArm);

        // Carton / caisse de récolte totalement fixe posé sur le chemin à côté de lui
        this.crateGroup = new THREE.Group();
        this.crateGroup.position.set(farmerX + 1.45, 0.04, farmerZ + 0.2);
        this.crateGroup.rotation.y = -0.22;
        this.crateGroup.visible = false;
        this.scene.add(this.crateGroup);

        const crateMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.36, 0.5), crateMat);
        crate.position.y = 0.18;
        this.crateGroup.add(crate);

        const cropColors = [0xfbbf24, 0x38bdf8, 0x34d399];
        cropColors.forEach((hex, idx) => {
            const bulb = new THREE.Mesh(
                new THREE.OctahedronGeometry(0.14, 1),
                new THREE.MeshStandardMaterial({
                    color: hex,
                    emissive: hex,
                    emissiveIntensity: 0.35,
                    roughness: 0.3
                })
            );
            bulb.position.set(-0.14 + idx * 0.14, 0.4, (idx % 2) * 0.06 - 0.03);
            this.crateGroup.add(bulb);
        });

        this.farmerTargetScale = 1.65;
    }

    updateMatrices(growth, swayTime = 0) {
        if (!this.spots.length || !this.stalkMesh) return;

        if (this.arenaMaterial) {
            const t = Math.min(1, growth * 1.2);
            this.arenaMaterial.color.setRGB(
                1 - t * 0.26,
                1 - t * 0.03,
                1 - t * 0.12
            );
        }

        const fT = Math.min(1, growth * 1.6);
        const fEase = 1 - Math.pow(1 - fT, 3);
        const fScale = Math.max(0.001, this.farmerTargetScale * fEase);

        if (this.farmerRoot) {
            this.farmerRoot.scale.setScalar(fScale);
        }
        if (this.crateGroup) {
            this.crateGroup.scale.setScalar(fScale);
        }

        for (let i = 0; i < this.spots.length; i++) {
            const s = this.spots[i];
            const radialOffset = (s.dist / this.maxDist) * 0.42;
            const localT = Math.min(1, Math.max(0, (growth * 1.48 - radialOffset) / 0.58));

            let ease = 0;
            if (localT > 0) {
                const c1 = 1.45;
                const c3 = c1 + 1;
                const u = localT - 1;
                ease = Math.max(0.001, 1 + c3 * u * u * u + c1 * u * u);
            } else {
                ease = 0.0001;
            }

            const sway = Math.sin(swayTime * 1.85 + s.phase) * 0.055 * Math.min(1, localT);
            const pulse = 1 + Math.sin(swayTime * 2.8 + s.phase) * 0.06 * Math.min(1, localT);

            this.dummy.position.set(s.x, 0.04, s.z);
            this.dummy.rotation.set(sway, s.rot + sway * 0.4, sway * 0.75);
            this.dummy.scale.set(s.scale * ease, s.scale * ease, s.scale * ease);
            this.dummy.updateMatrix();

            this.stalkMesh.setMatrixAt(i, this.dummy.matrix);
            this.frondMesh.setMatrixAt(i, this.dummy.matrix);
            this.sproutMesh.setMatrixAt(i, this.dummy.matrix);

            this.dummy.scale.set(s.scale * ease * pulse, s.scale * ease * pulse, s.scale * ease * pulse);
            this.dummy.updateMatrix();
            this.bulbMesh.setMatrixAt(i, this.dummy.matrix);
        }

        for (const m of this.meshes) {
            m.instanceMatrix.needsUpdate = true;
        }
    }

    bloom(animate = true) {
        if (!this.stalkMesh) return;
        this.active = true;
        for (const m of this.meshes) {
            m.visible = true;
        }
        if (this.spores) {
            this.spores.visible = true;
        }
        if (this.farmerRoot) {
            this.farmerRoot.visible = true;
        }
        if (this.crateGroup) {
            this.crateGroup.visible = true;
        }

        if (animate) {
            this.growth = 0.01;
            this.updateMatrices(this.growth, 0);
        } else {
            this.growth = 1;
            this.updateMatrices(1, 0);
            if (this.sporeMat) this.sporeMat.opacity = 0.75;
        }
    }

    reset() {
        this.active = false;
        this.growth = 0;
        if (this.arenaMaterial) {
            this.arenaMaterial.color.setRGB(1, 1, 1);
        }
        for (const m of this.meshes) {
            if (m) m.visible = false;
        }
        if (this.spores) {
            this.spores.visible = false;
            this.sporeMat.opacity = 0;
        }
        if (this.farmerRoot) {
            this.farmerRoot.visible = false;
        }
        if (this.crateGroup) {
            this.crateGroup.visible = false;
        }
    }

    update(dt, decorTime) {
        if (!this.active) return;

        if (this.growth < 1) {
            this.growth = Math.min(1, this.growth + dt * 0.55);
        }

        this.updateMatrices(this.growth, decorTime);

        if (this.spores && this.sporeMat) {
            this.sporeMat.opacity = Math.min(0.75, this.growth * 0.85);
            const posAttr = this.spores.geometry.attributes.position;
            const arr = posAttr.array;
            for (let i = 0; i < this.sporeBaseY.length; i++) {
                arr[i * 3 + 1] = this.sporeBaseY[i] + Math.sin(decorTime * 1.4 + this.sporePhase[i]) * 0.45;
            }
            posAttr.needsUpdate = true;
        }

        // Animation de remerciement du fermier (le carton à côté reste totalement immobile)
        if (this.farmerCharacter) {
            this.farmerCharacter.position.y = Math.abs(Math.sin(decorTime * 4.4)) * 0.32;
            this.farmerCharacter.rotation.y = Math.sin(decorTime * 1.5) * 0.18;

            this.farmerRightArm.rotation.z = 2.45 + Math.sin(decorTime * 9.5) * 0.42;
            this.farmerRightArm.rotation.x = 0.2 + Math.cos(decorTime * 4.75) * 0.14;

            this.farmerLeftArm.rotation.z = 0.12 + Math.sin(decorTime * 4.4) * 0.04;
            this.farmerLeftArm.rotation.x = -0.18;

            if (this.farmerHead) {
                this.farmerHead.rotation.x = Math.sin(decorTime * 4.4) * 0.12;
                this.farmerHead.rotation.z = Math.sin(decorTime * 3.1) * 0.08;
            }
        }
    }
}