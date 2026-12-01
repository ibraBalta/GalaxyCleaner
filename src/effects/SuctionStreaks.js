import * as THREE from 'three';

const MAX_AIR_PARTICLES = 140;

export class SuctionStreaks {
    constructor(scene) {
        const geo = new THREE.BoxGeometry(0.055, 0.055, 0.55);
        const mat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.65,
            depthWrite: false
        });

        this.mesh = new THREE.InstancedMesh(geo, mat, MAX_AIR_PARTICLES);
        this.mesh.frustumCulled = false;
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        scene.add(this.mesh);

        this.active = new Uint8Array(MAX_AIR_PARTICLES);
        this.start = new Float32Array(MAX_AIR_PARTICLES * 3);
        this.prog = new Float32Array(MAX_AIR_PARTICLES);
        this.speed = new Float32Array(MAX_AIR_PARTICLES);
        this.cursor = 0;
        this.spawnBudget = 0;

        this.dummy = new THREE.Object3D();
        this.vecStart = new THREE.Vector3();
        this.vecTarget = new THREE.Vector3();
        this.vecPos = new THREE.Vector3();

        for (let i = 0; i < MAX_AIR_PARTICLES; i++) {
            this.dummy.position.set(0, -100, 0);
            this.dummy.scale.set(0, 0, 0);
            this.dummy.updateMatrix();
            this.mesh.setMatrixAt(i, this.dummy.matrix);
        }
        this.mesh.instanceMatrix.needsUpdate = true;
    }

    reset() {
        this.active.fill(0);
    }

    addBudget(dt) {
        this.spawnBudget = Math.min(8, this.spawnBudget + dt * 55);
    }

    trySpawn(x, y, z) {
        if (this.spawnBudget < 1 || Math.random() >= 0.08) return;
        this.spawnBudget -= 1;
        this.spawn(x, y, z);
    }

    spawn(x, y, z) {
        const idx = this.cursor;
        this.cursor = (this.cursor + 1) % MAX_AIR_PARTICLES;
        this.active[idx] = 1;
        this.start[idx * 3] = x + (Math.random() - 0.5) * 0.45;
        this.start[idx * 3 + 1] = y + (Math.random() - 0.5) * 0.25;
        this.start[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.45;
        this.prog[idx] = 0;
        this.speed[idx] = 2.6 + Math.random() * 1.4;
    }

    update(dt, playerState) {
        const is4Way = playerState.equippedTool === '4way_suction';
        this.mesh.material.color.setHex(is4Way ? 0xe879f9 : 0xe0f2fe);

        const fwdX = -Math.sin(playerState.rotation);
        const fwdZ = -Math.cos(playerState.rotation);
        const rightX = -fwdZ;
        const rightZ = fwdX;
        const px = playerState.pos.x;
        const pz = playerState.pos.z;

        let dirty = false;
        for (let i = 0; i < MAX_AIR_PARTICLES; i++) {
            if (!this.active[i]) continue;
            dirty = true;
            this.prog[i] += dt * this.speed[i];

            if (this.prog[i] >= 1) {
                this.active[i] = 0;
                this.dummy.position.set(0, -100, 0);
                this.dummy.scale.set(0, 0, 0);
                this.dummy.updateMatrix();
                this.mesh.setMatrixAt(i, this.dummy.matrix);
                continue;
            }

            const sx = this.start[i * 3];
            const sy = this.start[i * 3 + 1];
            const sz = this.start[i * 3 + 2];

            let tx = px + fwdX * 1.35;
            let tz = pz + fwdZ * 1.35;
            if (is4Way) {
                const relX = sx - px;
                const relZ = sz - pz;
                const dFwd = relX * fwdX + relZ * fwdZ;
                const dRight = relX * rightX + relZ * rightZ;
                if (Math.abs(dFwd) >= Math.abs(dRight)) {
                    const sign = dFwd >= 0 ? 1 : -1;
                    tx = px + fwdX * 1.45 * sign;
                    tz = pz + fwdZ * 1.45 * sign;
                } else {
                    const sign = dRight >= 0 ? 1 : -1;
                    tx = px + rightX * 1.45 * sign;
                    tz = pz + rightZ * 1.45 * sign;
                }
            }

            const t = this.prog[i];
            const ease = t * t;
            this.vecStart.set(sx, sy, sz);
            this.vecTarget.set(tx, 0.65, tz);
            this.vecPos.lerpVectors(this.vecStart, this.vecTarget, ease);
            this.vecPos.y += Math.sin(t * Math.PI) * 0.22;

            this.dummy.position.copy(this.vecPos);
            this.dummy.lookAt(this.vecTarget);
            const fade = Math.sin(t * Math.PI);
            this.dummy.scale.set(fade, fade, 0.5 + fade * 1.1);
            this.dummy.updateMatrix();
            this.mesh.setMatrixAt(i, this.dummy.matrix);
        }

        if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
    }
}
