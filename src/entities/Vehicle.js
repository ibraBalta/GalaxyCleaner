import * as THREE from 'three';

export class Vehicle {
    constructor(skinConfig = {}) {
        this.group = new THREE.Group();
        this.skin = {
            primaryColor: skinConfig.primaryColor || 0xe74c3c,
            accentColor: skinConfig.accentColor || 0x34495e,
            glowColor: skinConfig.glowColor || 0x38bdf8
        };

        this.suctionRing = null;
        this.buildMesh();
    }

    buildMesh() {
        this.group.clear();

        const body = new THREE.Mesh(
            new THREE.CylinderGeometry(1.15, 1.35, 1.2, 24),
            new THREE.MeshStandardMaterial({ color: this.skin.primaryColor, metalness: 0.35, roughness: 0.35 })
        );
        body.position.y = 0.65;
        body.castShadow = true;
        this.group.add(body);

        const cockpit = new THREE.Mesh(
            new THREE.SphereGeometry(0.75, 16, 12),
            new THREE.MeshStandardMaterial({ color: this.skin.glowColor, metalness: 0.8, roughness: 0.1 })
        );
        cockpit.position.set(0, 1.25, 0.1);
        this.group.add(cockpit);

        const nozzle = new THREE.Mesh(
            new THREE.BoxGeometry(1.6, 0.55, 1.3),
            new THREE.MeshStandardMaterial({ color: this.skin.accentColor, metalness: 0.6, roughness: 0.3 })
        );
        nozzle.position.set(0, 0.35, -1.25);
        nozzle.castShadow = true;
        this.group.add(nozzle);
    }

    setSuctionRadius(radius) {
        if (this.suctionRing) {
            this.group.remove(this.suctionRing);
        }
        if (radius > 0) {
            this.suctionRing = new THREE.Mesh(
                new THREE.RingGeometry(radius - 0.15, radius, 48),
                new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
            );
            this.suctionRing.rotation.x = -Math.PI / 2;
            this.suctionRing.position.y = 0.05;
            this.group.add(this.suctionRing);
        }
    }
}