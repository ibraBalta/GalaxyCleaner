import * as THREE from 'three';

export class CelebrationBurst {
    constructor(scene, options = {}) {
        this.scene = scene;
        this.options = options;
        this.particles = [];
        this.sharedGeo = null;
    }

    spawn() {
        const {
            colors = [0xfacc15, 0x4ade80, 0x38bdf8, 0xfbbf24, 0xffffff],
            count = 90,
            size = 0.26,
            minRadius = 0,
            maxRadius = 40,
            minY = 0.5,
            rangeY = 1.5,
            speedXZ = 8,
            minVy = 7,
            rangeVy = 9,
            minRot = 4,
            rangeRot = 6,
            minLife = 1.8,
            rangeLife = 0.9,
            rng = () => Math.random()
        } = this.options;

        if (!this.sharedGeo) {
            this.sharedGeo = new THREE.OctahedronGeometry(size, 0);
        }

        for (let i = 0; i < count; i++) {
            const mat = new THREE.MeshBasicMaterial({
                color: colors[i % colors.length],
                transparent: true,
                opacity: 1
            });
            const mesh = new THREE.Mesh(this.sharedGeo, mat);
            const angle = rng(i, 0) * Math.PI * 2;
            const radius = minRadius + rng(i, 1) * Math.max(0.1, maxRadius - minRadius);
            mesh.position.set(
                Math.cos(angle) * radius,
                minY + rng(i, 2) * rangeY,
                Math.sin(angle) * radius
            );
            this.scene.add(mesh);

            this.particles.push({
                mesh,
                vx: (rng(i, 3) - 0.5) * speedXZ,
                vy: minVy + rng(i, 4) * rangeVy,
                vz: (rng(i, 5) - 0.5) * speedXZ,
                rotSpeed: minRot + rng(i, 6) * rangeRot,
                life: 0,
                maxLife: minLife + rng(i, 7) * rangeLife
            });
        }
    }

    update(dt) {
        if (!this.particles.length) return;
        const gravity = this.options.gravity ?? 14;

        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.life += dt;
            p.vy -= gravity * dt;
            p.mesh.position.x += p.vx * dt;
            p.mesh.position.y += p.vy * dt;
            p.mesh.position.z += p.vz * dt;
            p.mesh.rotation.x += p.rotSpeed * dt;
            p.mesh.rotation.y += p.rotSpeed * dt;
            p.mesh.material.opacity = Math.max(0, 1 - p.life / p.maxLife);

            if (p.life >= p.maxLife) {
                this.scene.remove(p.mesh);
                p.mesh.material.dispose();
                this.particles.splice(i, 1);
            }
        }
    }

    clear() {
        for (const p of this.particles) {
            this.scene.remove(p.mesh);
            p.mesh.material.dispose();
        }
        this.particles.length = 0;
    }
}
