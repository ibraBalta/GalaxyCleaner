import * as THREE from 'three';

export class EarthCornField {
    constructor(scene, arenaHalfSize, rowCount, basePos, baseRadius) {
        this.scene = scene;
        this.arenaHalfSize = arenaHalfSize;
        this.rowCount = Math.max(2, rowCount);
        this.basePos = basePos;
        this.baseRadius = baseRadius;

        this.active = false;
        this.growth = 0;
        this.spots = [];
        this.dummy = new THREE.Object3D();

        this.setupFurrows();
        this.setupMeshes();
    }

    setupFurrows() {
        const limit = this.arenaHalfSize - 1.2;
        const span = limit * 2;
        const step = span / this.rowCount;

        this.furrowMat = new THREE.MeshStandardMaterial({
            color: 0x453222,
            roughness: 0.95
        });
        const furrowGeo = new THREE.PlaneGeometry(1.15, span);
        furrowGeo.rotateX(-Math.PI / 2);

        const group = new THREE.Group();
        for (let r = 0; r < this.rowCount; r++) {
            const rx = -limit + step * (r + 0.5);
            const strip = new THREE.Mesh(furrowGeo, this.furrowMat);
            strip.position.set(rx, 0.015, 0);
            strip.receiveShadow = true;
            group.add(strip);
        }
        this.scene.add(group);
    }

    setupMeshes() {
        const limit = this.arenaHalfSize - 1.8;
        const span = (this.arenaHalfSize - 1.2) * 2;
        const step = span / this.rowCount;
        const spots = [];

        for (let r = 0; r < this.rowCount; r++) {
            const rx = -(this.arenaHalfSize - 1.2) + step * (r + 0.5);
            for (let z = -limit; z <= limit; z += 1.65) {
                if (Math.hypot(rx - this.basePos.x, z - this.basePos.z) < this.baseRadius + 2.2) continue;
                const jx = rx + Math.sin(r * 12.9898 + z * 78.233) * 0.22;
                const jz = z + Math.cos(r * 45.164 + z * 19.19) * 0.22;
                const scale = 0.85 + ((Math.abs(Math.sin(r * 3.1 + z * 1.7)) * 100) % 35) / 100;
                const rot = (r * 1.3 + z * 0.7) % (Math.PI * 2);
                spots.push({ x: jx, z: jz, scale, rot });
            }
        }

        this.spots = spots;
        const count = spots.length;

        const stalkGeo = new THREE.CylinderGeometry(0.05, 0.11, 2.35, 6);
        stalkGeo.translate(0, 1.175, 0);
        const stalkMat = new THREE.MeshStandardMaterial({ color: 0x3f8f29, roughness: 0.78 });

        const leafGeo = new THREE.BoxGeometry(0.95, 0.05, 0.18);
        leafGeo.translate(0, 1.25, 0);
        const leafMat = new THREE.MeshStandardMaterial({ color: 0x57b83b, roughness: 0.75 });

        const cobGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.58, 7);
        cobGeo.translate(0.14, 1.48, 0.08);
        cobGeo.rotateZ(-0.28);
        const cobMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.18, roughness: 0.45 });

        const tasselGeo = new THREE.ConeGeometry(0.14, 0.45, 5);
        tasselGeo.translate(0, 2.52, 0);
        const tasselMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.6 });

        this.stalkMesh = new THREE.InstancedMesh(stalkGeo, stalkMat, count);
        this.leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, count);
        this.cobMesh = new THREE.InstancedMesh(cobGeo, cobMat, count);
        this.tasselMesh = new THREE.InstancedMesh(tasselGeo, tasselMat, count);
        this.meshes = [this.stalkMesh, this.leafMesh, this.cobMesh, this.tasselMesh];

        for (const m of this.meshes) {
            m.visible = false;
            m.castShadow = true;
            m.receiveShadow = true;
            m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            this.scene.add(m);
        }
    }

    updateMatrices(growth, swayTime = 0) {
        if (!this.spots.length || !this.stalkMesh) return;
        const g = Math.max(0.001, growth);
        for (let i = 0; i < this.spots.length; i++) {
            const s = this.spots[i];
            const stagger = Math.min(1, Math.max(0, (g * 1.25) - ((i % 17) / 17) * 0.25));
            const ease = 1 - Math.pow(1 - stagger, 3);
            const sway = Math.sin(swayTime * 2.1 + s.x * 0.25 + s.z * 0.2) * 0.045 * ease;

            this.dummy.position.set(s.x, 0, s.z);
            this.dummy.rotation.set(sway, s.rot, sway * 0.7);
            this.dummy.scale.set(s.scale * ease, s.scale * ease, s.scale * ease);
            this.dummy.updateMatrix();

            for (const m of this.meshes) {
                m.setMatrixAt(i, this.dummy.matrix);
            }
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
        if (this.furrowMat) {
            this.furrowMat.color.setHex(0x3a4a24);
        }

        if (animate) {
            this.growth = 0.01;
            this.updateMatrices(this.growth, 0);
        } else {
            this.growth = 1;
            this.updateMatrices(1, 0);
        }
    }

    reset() {
        this.active = false;
        this.growth = 0;
        if (this.furrowMat) {
            this.furrowMat.color.setHex(0x453222);
        }
        for (const m of this.meshes) {
            if (m) m.visible = false;
        }
    }

    update(dt, decorTime) {
        if (!this.active) return;
        if (this.growth < 1) {
            this.growth = Math.min(1, this.growth + dt * 0.65);
        }
        this.updateMatrices(this.growth, decorTime);
    }
}
