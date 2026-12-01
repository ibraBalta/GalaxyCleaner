import * as THREE from 'three';
import { buildVehicleToolVisuals } from './vehicleTools.js';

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
        this.forkGroup = buildVehicleToolVisuals(
            this.toolVisualGroup,
            this.equippedTool,
            this.skin,
            this.pushWidthScale,
            this.pushLengthScale
        );
    }

    setSuctionRadius(radius) {
        this.suctionRadius = radius;
    }
}