import * as THREE from 'three';

export class EarthAnimals {
    constructor(scene) {
        this.scene = scene;
        this.animals = [];
        this.setup();
    }

    createAnimal(species, x, z, rotY) {
        const group = new THREE.Group();
        group.position.set(x, 0, z);
        group.rotation.y = rotY;

        const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
        const headPivot = new THREE.Group();

        if (species === 'cow') {
            const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.88 });
            const spotMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 });
            const muzzleMat = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.8 });

            const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.05, 1.95), whiteMat);
            body.position.y = 1.15;
            body.castShadow = true;
            group.add(body);

            const spot1 = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.62, 0.75), spotMat);
            spot1.position.set(0, 1.25, 0.25);
            group.add(spot1);

            for (const [lx, lz] of [[-0.38, 0.68], [0.38, 0.68], [-0.38, -0.68], [0.38, -0.68]]) {
                const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.22), whiteMat);
                leg.position.set(lx, 0.36, lz);
                group.add(leg);
            }

            headPivot.position.set(0, 1.35, 1.0);
            const head = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.68, 0.75), whiteMat);
            head.position.set(0, 0.05, 0.35);
            headPivot.add(head);

            const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 0.25), muzzleMat);
            muzzle.position.set(0, -0.1, 0.75);
            headPivot.add(muzzle);
        } else if (species === 'sheep') {
            const woolMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.96 });
            const faceMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });

            const wool = new THREE.Mesh(new THREE.DodecahedronGeometry(0.82, 1), woolMat);
            wool.scale.set(0.95, 0.85, 1.25);
            wool.position.y = 0.88;
            wool.castShadow = true;
            group.add(wool);

            for (const [lx, lz] of [[-0.28, 0.42], [0.28, 0.42], [-0.28, -0.42], [0.28, -0.42]]) {
                const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.16), legMat);
                leg.position.set(lx, 0.26, lz);
                group.add(leg);
            }

            headPivot.position.set(0, 0.95, 0.85);
            const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.54), faceMat);
            head.position.set(0, 0, 0.24);
            headPivot.add(head);
        } else {
            const coatMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.8 });
            const maneMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.9 });

            const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 2.15), coatMat);
            body.position.y = 1.42;
            body.castShadow = true;
            group.add(body);

            for (const [lx, lz] of [[-0.34, 0.78], [0.34, 0.78], [-0.34, -0.78], [0.34, -0.78]]) {
                const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.95, 0.2), coatMat);
                leg.position.set(lx, 0.475, lz);
                group.add(leg);
            }

            const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 0.22), maneMat);
            tail.position.set(0, 1.25, -1.15);
            tail.rotation.x = 0.25;
            group.add(tail);

            headPivot.position.set(0, 1.68, 0.98);
            const neck = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.95, 0.52), coatMat);
            neck.position.set(0, 0.35, 0.18);
            neck.rotation.x = 0.38;
            headPivot.add(neck);

            const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.88), coatMat);
            head.position.set(0, 0.72, 0.55);
            head.rotation.x = 0.25;
            headPivot.add(head);
        }

        group.add(headPivot);
        this.scene.add(group);
        this.animals.push({
            group,
            headPivot,
            baseX: x,
            baseZ: z,
            baseRot: rotY,
            phase: Math.random() * Math.PI * 2,
            roamRadius: 0.28 + Math.random() * 0.25,
            speed: 0.12 + Math.random() * 0.08
        });
    }

    setup() {
        this.createAnimal('cow', -54, -22, 0.8);
        this.createAnimal('cow', -60, -14, -1.2);
        this.createAnimal('cow', -52, -4, 2.1);
        this.createAnimal('cow', -58, 6, 0.3);

        this.createAnimal('sheep', -24, 54, 0.5);
        this.createAnimal('sheep', -18, 57, -0.9);
        this.createAnimal('sheep', -12, 53, 1.7);
        this.createAnimal('sheep', -20, 61, 2.6);
        this.createAnimal('sheep', 6, 55, -0.4);
        this.createAnimal('sheep', 12, 58, 1.1);

        this.createAnimal('horse', -24, -56, 1.2);
        this.createAnimal('horse', -14, -60, -0.7);
        this.createAnimal('horse', 8, -57, 2.3);
    }

    update(decorTime) {
        for (const a of this.animals) {
            const t = decorTime * a.speed + a.phase;
            a.group.position.x = a.baseX + Math.cos(t) * a.roamRadius;
            a.group.position.z = a.baseZ + Math.sin(t) * a.roamRadius;
            a.group.rotation.y = a.baseRot + Math.sin(t * 0.8) * 0.18;
            a.headPivot.rotation.x = Math.max(0, Math.sin(decorTime * 0.9 + a.phase)) * 0.32;
        }
    }
}
