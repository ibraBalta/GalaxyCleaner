import * as THREE from 'three';

export class Vehicle {
    constructor(skinConfig = {}) {
        this.group = new THREE.Group();
        this.skin = {
            primaryColor: skinConfig.primaryColor || 0xf59e0b,
            accentColor: skinConfig.accentColor || 0x475569,
            glowColor: skinConfig.glowColor || 0x38bdf8
        };

        this.equippedTool = null;
        this.suctionRadius = 0;
        this.pushWidthScale = 1;
        this.pushLengthScale = 1;
        this.toolVisualGroup = new THREE.Group();
        this.forkGroup = null;

        this.buildMesh();
    }

    buildMesh() {
        this.group.clear();

        const hullMat = new THREE.MeshStandardMaterial({
            color: this.skin.primaryColor,
            metalness: 0.3,
            roughness: 0.45
        });
        const darkMetalMat = new THREE.MeshStandardMaterial({
            color: this.skin.accentColor,
            metalness: 0.65,
            roughness: 0.35
        });
        const lightMetalMat = new THREE.MeshStandardMaterial({
            color: 0xcbd5e1,
            metalness: 0.55,
            roughness: 0.3
        });
        const eyeLensMat = new THREE.MeshStandardMaterial({
            color: 0x0f172a,
            emissive: this.skin.glowColor,
            emissiveIntensity: 0.65,
            metalness: 0.85,
            roughness: 0.1
        });

        const body = new THREE.Mesh(
            new THREE.BoxGeometry(1.48, 0.95, 1.38),
            hullMat
        );
        body.position.set(0, 0.72, 0.05);
        body.castShadow = true;
        this.group.add(body);

        for (const side of [-1, 1]) {
            const tread = new THREE.Mesh(
                new THREE.BoxGeometry(0.36, 0.52, 1.62),
                darkMetalMat
            );
            tread.position.set(side * 0.92, 0.28, 0.02);
            tread.castShadow = true;
            this.group.add(tread);

            for (const rz of [-0.55, 0.58]) {
                const roller = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.18, 0.18, 0.4, 12),
                    lightMetalMat
                );
                roller.rotation.z = Math.PI / 2;
                roller.position.set(side * 0.92, 0.24, rz);
                this.group.add(roller);
            }
        }

        const headGroup = new THREE.Group();
        headGroup.position.set(0, 1.38, -0.25);

        const neck = new THREE.Mesh(
            new THREE.BoxGeometry(0.45, 0.22, 0.35),
            darkMetalMat
        );
        neck.position.set(0, -0.14, 0.05);
        headGroup.add(neck);

        for (const eyeSide of [-1, 1]) {
            const housing = new THREE.Mesh(
                new THREE.BoxGeometry(0.46, 0.32, 0.38),
                lightMetalMat
            );
            housing.position.set(eyeSide * 0.3, 0.04, -0.06);
            housing.castShadow = true;
            headGroup.add(housing);

            const lens = new THREE.Mesh(
                new THREE.CylinderGeometry(0.11, 0.11, 0.1, 16),
                eyeLensMat
            );
            lens.rotation.x = Math.PI / 2;
            lens.position.set(eyeSide * 0.3, 0.04, -0.25);
            headGroup.add(lens);
        }

        const antenna = new THREE.Mesh(
            new THREE.CylinderGeometry(0.025, 0.03, 0.42, 8),
            lightMetalMat
        );
        antenna.position.set(0.55, 0.34, 0.02);
        antenna.rotation.z = -0.22;
        headGroup.add(antenna);

        this.group.add(headGroup);

        this.toolVisualGroup = new THREE.Group();
        this.group.add(this.toolVisualGroup);

        this.rebuildToolVisuals();
    }

    setEquippedTool(toolId) {
        if (this.equippedTool === toolId) return;
        this.equippedTool = toolId || null;
        this.rebuildToolVisuals();
    }

    setForkScale(widthScale = 1, lengthScale = 1) {
        this.pushWidthScale = Math.max(0.5, widthScale || 1);
        this.pushLengthScale = Math.max(0.5, lengthScale || 1);
        if (this.forkGroup) {
            this.forkGroup.scale.set(
                this.pushWidthScale,
                1 + (this.pushWidthScale - 1) * 0.2,
                this.pushLengthScale
            );
        }
    }

    rebuildToolVisuals() {
        this.toolVisualGroup.clear();
        this.forkGroup = null;

        const nozzleMat = new THREE.MeshStandardMaterial({
            color: this.skin.accentColor,
            metalness: 0.65,
            roughness: 0.28
        });

        const glowMat = new THREE.MeshBasicMaterial({
            color: 0xa855f7
        });

        if (this.equippedTool === '4way_suction') {
            const frontArm = new THREE.Mesh(
                new THREE.BoxGeometry(0.36, 0.24, 0.62),
                nozzleMat
            );
            frontArm.position.set(0, 0.56, -0.82);
            frontArm.castShadow = true;
            this.toolVisualGroup.add(frontArm);

            const directions = [
                { x: 0, z: -1.32, rotY: 0 },
                { x: 0, z: 1.32, rotY: Math.PI },
                { x: -1.32, z: 0, rotY: Math.PI / 2 },
                { x: 1.32, z: 0, rotY: -Math.PI / 2 }
            ];

            for (const dir of directions) {
                const nozzle = new THREE.Mesh(
                    new THREE.BoxGeometry(1.35, 0.46, 0.95),
                    nozzleMat
                );
                nozzle.position.set(dir.x, 0.62, dir.z);
                nozzle.rotation.y = dir.rotY;
                nozzle.castShadow = true;
                this.toolVisualGroup.add(nozzle);

                const tip = new THREE.Mesh(
                    new THREE.BoxGeometry(1.15, 0.12, 0.12),
                    glowMat
                );
                tip.position.set(dir.x * 1.34, 0.62, dir.z * 1.34);
                tip.rotation.y = dir.rotY;
                this.toolVisualGroup.add(tip);
            }
        } else if (this.equippedTool === 'twin_fork') {
            this.forkGroup = new THREE.Group();
            this.forkGroup.position.set(0, 0.44, -1.05);

            const forkMat = new THREE.MeshStandardMaterial({
                color: 0x64748b,
                emissive: 0x334155,
                emissiveIntensity: 0.35,
                metalness: 0.7,
                roughness: 0.25
            });
            const tipMat = new THREE.MeshStandardMaterial({
                color: 0xfacc15,
                emissive: 0xeab308,
                emissiveIntensity: 0.85,
                metalness: 0.35,
                roughness: 0.2
            });

            const mountArm = new THREE.Mesh(
                new THREE.BoxGeometry(0.34, 0.24, 0.55),
                forkMat
            );
            mountArm.position.set(0, 0.06, 0.12);
            mountArm.castShadow = true;
            this.forkGroup.add(mountArm);

            const baseBar = new THREE.Mesh(
                new THREE.BoxGeometry(0.9, 0.34, 0.32),
                forkMat
            );
            baseBar.position.set(0, 0, -0.25);
            baseBar.castShadow = true;
            this.forkGroup.add(baseBar);

            for (const side of [-1, 1]) {
                const arm = new THREE.Mesh(
                    new THREE.BoxGeometry(1.15, 0.32, 0.3),
                    forkMat
                );
                arm.position.set(side * 0.92, 0, -0.45);
                arm.rotation.y = side * -0.28;
                arm.castShadow = true;
                this.forkGroup.add(arm);

                const outerTip = new THREE.Mesh(
                    new THREE.BoxGeometry(0.46, 0.38, 0.42),
                    tipMat
                );
                outerTip.position.set(side * 1.58, 0, -0.66);
                outerTip.rotation.y = side * -0.28;
                outerTip.castShadow = true;
                this.forkGroup.add(outerTip);
            }

            this.forkGroup.scale.set(
                this.pushWidthScale,
                1 + (this.pushWidthScale - 1) * 0.2,
                this.pushLengthScale
            );
            this.toolVisualGroup.add(this.forkGroup);
        } else {
            const frontArm = new THREE.Mesh(
                new THREE.BoxGeometry(0.38, 0.24, 0.6),
                nozzleMat
            );
            frontArm.position.set(0, 0.56, -0.78);
            frontArm.castShadow = true;
            this.toolVisualGroup.add(frontArm);

            const frontNozzle = new THREE.Mesh(
                new THREE.BoxGeometry(1.5, 0.48, 1.15),
                nozzleMat
            );
            frontNozzle.position.set(0, 0.62, -1.24);
            frontNozzle.castShadow = true;
            this.toolVisualGroup.add(frontNozzle);
        }
    }

    setSuctionRadius(radius) {
        this.suctionRadius = radius;
    }
}