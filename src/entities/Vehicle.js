import * as THREE from 'three';

export class Vehicle {
    constructor(skinConfig = {}) {
        this.group = new THREE.Group();
        this.skin = {
            primaryColor: skinConfig.primaryColor || 0xe74c3c,
            accentColor: skinConfig.accentColor || 0x34495e,
            glowColor: skinConfig.glowColor || 0x38bdf8
        };

        this.equippedTool = null;
        this.suctionRadius = 0;
        this.suctionZoneMesh = null;
        this.toolVisualGroup = new THREE.Group();

        this.buildMesh();
    }

    buildMesh() {
        this.group.clear();

        const body = new THREE.Mesh(
            new THREE.CylinderGeometry(1.15, 1.35, 1.2, 24),
            new THREE.MeshStandardMaterial({
                color: this.skin.primaryColor,
                metalness: 0.35,
                roughness: 0.35
            })
        );
        body.position.y = 0.65;
        body.castShadow = true;
        this.group.add(body);

        const cockpit = new THREE.Mesh(
            new THREE.SphereGeometry(0.75, 16, 12),
            new THREE.MeshStandardMaterial({
                color: this.skin.glowColor,
                metalness: 0.8,
                roughness: 0.1
            })
        );
        cockpit.position.set(0, 1.25, 0.1);
        this.group.add(cockpit);

        this.toolVisualGroup = new THREE.Group();
        this.group.add(this.toolVisualGroup);

        this.rebuildToolVisuals();
        this.rebuildSuctionZoneVisual();
    }

    setEquippedTool(toolId) {
        if (this.equippedTool === toolId) return;
        this.equippedTool = toolId || null;
        this.rebuildToolVisuals();
        this.rebuildSuctionZoneVisual();
    }

    rebuildToolVisuals() {
        this.toolVisualGroup.clear();

        const nozzleMat = new THREE.MeshStandardMaterial({
            color: this.skin.accentColor,
            metalness: 0.6,
            roughness: 0.3
        });

        const glowMat = new THREE.MeshBasicMaterial({
            color: 0xa855f7
        });

        if (this.equippedTool === '4way_suction') {
            // 4 buses cardinales (avant, arrière, gauche, droite) + anneau énergétique sur le châssis
            const directions = [
                { x: 0, z: -1.32, rotY: 0 },
                { x: 0, z: 1.32, rotY: Math.PI },
                { x: -1.32, z: 0, rotY: Math.PI / 2 },
                { x: 1.32, z: 0, rotY: -Math.PI / 2 }
            ];

            for (const dir of directions) {
                const nozzle = new THREE.Mesh(
                    new THREE.BoxGeometry(1.35, 0.5, 0.95),
                    nozzleMat
                );
                nozzle.position.set(dir.x, 0.35, dir.z);
                nozzle.rotation.y = dir.rotY;
                nozzle.castShadow = true;
                this.toolVisualGroup.add(nozzle);

                const tip = new THREE.Mesh(
                    new THREE.BoxGeometry(1.15, 0.12, 0.12),
                    glowMat
                );
                tip.position.set(dir.x * 1.34, 0.35, dir.z * 1.34);
                tip.rotation.y = dir.rotY;
                this.toolVisualGroup.add(tip);
            }

            const halo = new THREE.Mesh(
                new THREE.TorusGeometry(1.32, 0.08, 10, 32),
                glowMat
            );
            halo.rotation.x = Math.PI / 2;
            halo.position.y = 0.85;
            this.toolVisualGroup.add(halo);
        } else {
            // Outil par défaut : buse frontale uniquement (-Z)
            const frontNozzle = new THREE.Mesh(
                new THREE.BoxGeometry(1.6, 0.55, 1.3),
                nozzleMat
            );
            frontNozzle.position.set(0, 0.35, -1.25);
            frontNozzle.castShadow = true;
            this.toolVisualGroup.add(frontNozzle);
        }
    }

    setSuctionRadius(radius) {
        this.suctionRadius = radius;
        this.rebuildSuctionZoneVisual();
    }

    rebuildSuctionZoneVisual() {
        if (this.suctionZoneMesh) {
            this.group.remove(this.suctionZoneMesh);
            this.suctionZoneMesh.geometry.dispose();
            this.suctionZoneMesh.material.dispose();
            this.suctionZoneMesh = null;
        }

        if (this.suctionRadius <= 0) return;

        const is4Way = this.equippedTool === '4way_suction';
        const mat = new THREE.MeshBasicMaterial({
            color: is4Way ? 0xc084fc : 0xffffff,
            transparent: true,
            opacity: 0.35,
            side: THREE.DoubleSide
        });

        let geo;
        if (is4Way) {
            // Zone complète 360° autour du véhicule
            geo = new THREE.RingGeometry(this.suctionRadius - 0.16, this.suctionRadius, 48);
        } else {
            // Arc frontal devant le véhicule (aligné avec -Z après rotation.x = -PI/2)
            const arcAngle = Math.PI * 0.72; // ~130° devant
            const startAngle = Math.PI / 2 - arcAngle / 2;
            geo = new THREE.RingGeometry(
                this.suctionRadius - 0.16,
                this.suctionRadius,
                32,
                1,
                startAngle,
                arcAngle
            );
        }

        this.suctionZoneMesh = new THREE.Mesh(geo, mat);
        this.suctionZoneMesh.rotation.x = -Math.PI / 2;
        this.suctionZoneMesh.position.y = 0.05;
        this.group.add(this.suctionZoneMesh);
    }
}