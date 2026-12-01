import * as THREE from 'three';
import { PlanetLevelScene } from './PlanetLevelScene.js';

export class EarthLevelScene extends PlanetLevelScene {
    constructor(vehicle, onHUDChange, itemConfig = {}) {
        const userOnWorldCleared = itemConfig.onWorldCleared;
        super(vehicle, onHUDChange, {
            ...itemConfig,
            saveKey: 'gc_world_earth_v1',
            skyColor: 0x87ceeb,
            fogNear: 75,
            fogFar: 220,
            groundColor: 0x578c46,
            groundRoughness: 0.92,
            fenceStyle: 'wood_gate',
            fencePostColor: 0x5c3a21,
            fenceRailColor: 0x7c5030,
            padRingColor: 0x38bdf8,
            shipAccentColor: 0x38bdf8,
            geometry: itemConfig.geometry || new THREE.DodecahedronGeometry(0.32, 0),
            spawnLayout: 'rows',
            rowCount: itemConfig.rowCount ?? 18,
            rowSpread: Math.min(itemConfig.rowSpread ?? 0.32, 0.34),
            rowHeight: itemConfig.rowHeight ?? 0.85,
            safeShipMargin: itemConfig.safeShipMargin ?? 2.2,
            onWorldCleared: () => {
                this.bloomCornField(true);
                userOnWorldCleared?.();
            }
        });

        this.decorTime = 0;
        this.animals = [];
        this.cornActive = false;
        this.cornGrowth = 0;
        this.celebrationParticles = [];

        this.setupCropFurrows();
        this.setupCornFieldMeshes();
        this.setupCountrysideHills();
        this.setupFarmAndHouse();
        this.setupAnimals();

        if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.bloomCornField(false);
        }
    }

    setupCropFurrows() {
        const limit = this.arenaHalfSize - 1.2;
        const rows = Math.max(2, this.itemConfig.rowCount);
        const span = limit * 2;
        const step = span / rows;

        this.furrowMat = new THREE.MeshStandardMaterial({
            color: 0x453222,
            roughness: 0.95
        });
        const furrowGeo = new THREE.PlaneGeometry(1.15, span);
        furrowGeo.rotateX(-Math.PI / 2);

        const group = new THREE.Group();
        for (let r = 0; r < rows; r++) {
            const rx = -limit + step * (r + 0.5);
            const strip = new THREE.Mesh(furrowGeo, this.furrowMat);
            strip.position.set(rx, 0.015, 0);
            strip.receiveShadow = true;
            group.add(strip);
        }
        this.scene.add(group);
    }

    setupCornFieldMeshes() {
        const limit = this.arenaHalfSize - 1.8;
        const rows = Math.max(2, this.itemConfig.rowCount);
        const span = (this.arenaHalfSize - 1.2) * 2;
        const step = span / rows;
        const spots = [];

        for (let r = 0; r < rows; r++) {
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

        this.cornSpots = spots;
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

        this.cornStalkMesh = new THREE.InstancedMesh(stalkGeo, stalkMat, count);
        this.cornLeafMesh = new THREE.InstancedMesh(leafGeo, leafMat, count);
        this.cornCobMesh = new THREE.InstancedMesh(cobGeo, cobMat, count);
        this.cornTasselMesh = new THREE.InstancedMesh(tasselGeo, tasselMat, count);

        for (const m of [this.cornStalkMesh, this.cornLeafMesh, this.cornCobMesh, this.cornTasselMesh]) {
            m.visible = false;
            m.castShadow = true;
            m.receiveShadow = true;
            m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            this.scene.add(m);
        }

        this.cornDummy = new THREE.Object3D();
    }

    updateCornMatrices(growth, swayTime = 0) {
        if (!this.cornSpots || !this.cornStalkMesh) return;
        const g = Math.max(0.001, growth);
        for (let i = 0; i < this.cornSpots.length; i++) {
            const s = this.cornSpots[i];
            const stagger = Math.min(1, Math.max(0, (g * 1.25) - ((i % 17) / 17) * 0.25));
            const ease = 1 - Math.pow(1 - stagger, 3);
            const sway = Math.sin(swayTime * 2.1 + s.x * 0.25 + s.z * 0.2) * 0.045 * ease;

            this.cornDummy.position.set(s.x, 0, s.z);
            this.cornDummy.rotation.set(sway, s.rot, sway * 0.7);
            this.cornDummy.scale.set(s.scale * ease, s.scale * ease, s.scale * ease);
            this.cornDummy.updateMatrix();

            this.cornStalkMesh.setMatrixAt(i, this.cornDummy.matrix);
            this.cornLeafMesh.setMatrixAt(i, this.cornDummy.matrix);
            this.cornCobMesh.setMatrixAt(i, this.cornDummy.matrix);
            this.cornTasselMesh.setMatrixAt(i, this.cornDummy.matrix);
        }
        for (const m of [this.cornStalkMesh, this.cornLeafMesh, this.cornCobMesh, this.cornTasselMesh]) {
            m.instanceMatrix.needsUpdate = true;
        }
    }

    spawnCelebrationBurst() {
        const colors = [0xfacc15, 0x4ade80, 0x38bdf8, 0xfbbf24, 0xffffff];
        const geo = new THREE.OctahedronGeometry(0.26, 0);

        for (let i = 0; i < 90; i++) {
            const mat = new THREE.MeshBasicMaterial({
                color: colors[i % colors.length],
                transparent: true,
                opacity: 1
            });
            const mesh = new THREE.Mesh(geo, mat);
            const angle = Math.random() * Math.PI * 2;
            const radius = Math.random() * (this.arenaHalfSize - 4);
            mesh.position.set(Math.cos(angle) * radius, 0.5 + Math.random() * 1.5, Math.sin(angle) * radius);
            this.scene.add(mesh);

            this.celebrationParticles.push({
                mesh,
                vx: (Math.random() - 0.5) * 8,
                vy: 7 + Math.random() * 9,
                vz: (Math.random() - 0.5) * 8,
                rotSpeed: 4 + Math.random() * 6,
                life: 0,
                maxLife: 1.8 + Math.random() * 0.9
            });
        }
    }

    bloomCornField(animate = true) {
        if (!this.cornStalkMesh) return;
        this.cornActive = true;
        for (const m of [this.cornStalkMesh, this.cornLeafMesh, this.cornCobMesh, this.cornTasselMesh]) {
            m.visible = true;
        }
        if (this.furrowMat) {
            this.furrowMat.color.setHex(0x3a4a24);
        }

        if (animate) {
            this.cornGrowth = 0.01;
            this.updateCornMatrices(this.cornGrowth, 0);
            this.spawnCelebrationBurst();
        } else {
            this.cornGrowth = 1;
            this.updateCornMatrices(1, 0);
        }
    }

    resetCornField() {
        this.cornActive = false;
        this.cornGrowth = 0;
        if (this.furrowMat) {
            this.furrowMat.color.setHex(0x453222);
        }
        for (const m of [this.cornStalkMesh, this.cornLeafMesh, this.cornCobMesh, this.cornTasselMesh]) {
            if (m) m.visible = false;
        }
    }

    spawnItems(forceFresh = false) {
        super.spawnItems(forceFresh);
        if (forceFresh) {
            this.resetCornField();
        } else if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.bloomCornField?.(false);
        }
    }

    setupCountrysideHills() {
        const outerGrass = new THREE.Mesh(
            new THREE.PlaneGeometry(480, 480),
            new THREE.MeshStandardMaterial({ color: 0x4d7c3f, roughness: 0.95 })
        );
        outerGrass.rotation.x = -Math.PI / 2;
        outerGrass.position.y = -0.05;
        outerGrass.receiveShadow = true;
        this.scene.add(outerGrass);

        const gateTrack = new THREE.Mesh(
            new THREE.PlaneGeometry(16, 6.2),
            new THREE.MeshStandardMaterial({ color: 0x6b533b, roughness: 0.96 })
        );
        gateTrack.rotation.x = -Math.PI / 2;
        gateTrack.position.set(51.5, -0.025, 0);
        gateTrack.receiveShadow = true;
        this.scene.add(gateTrack);

        const roadMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 });
        const road = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 260), roadMat);
        road.rotation.x = -Math.PI / 2;
        road.position.set(62, -0.02, 0);
        road.receiveShadow = true;
        this.scene.add(road);

        const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
        for (let z = -120; z <= 120; z += 9) {
            const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 3.6), lineMat);
            dash.rotation.x = -Math.PI / 2;
            dash.position.set(62, -0.01, z);
            this.scene.add(dash);
        }

        const hillMat = new THREE.MeshStandardMaterial({ color: 0x3f6b34, roughness: 0.96 });
        const hillGeo = new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5);

        const hills = [
            [-115, -115, 42, 16, 38],
            [-40, -130, 52, 20, 40],
            [45, -125, 48, 18, 36],
            [125, -105, 45, 17, 42],
            [-130, -25, 40, 15, 48],
            [-125, 65, 44, 16, 42],
            [130, 10, 42, 16, 50],
            [115, 105, 46, 17, 40],
            [-30, 130, 54, 18, 38]
        ];

        for (const [hx, hz, sx, sy, sz] of hills) {
            const hill = new THREE.Mesh(hillGeo, hillMat);
            hill.position.set(hx, -0.2, hz);
            hill.scale.set(sx, sy, sz);
            hill.receiveShadow = true;
            this.scene.add(hill);
        }

        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
        const leafMats = [
            new THREE.MeshStandardMaterial({ color: 0x2d5a27, roughness: 0.85 }),
            new THREE.MeshStandardMaterial({ color: 0x3b7232, roughness: 0.85 }),
            new THREE.MeshStandardMaterial({ color: 0x4d853a, roughness: 0.85 })
        ];

        const treeSpots = [
            [-58, -52], [-66, -34], [-56, -12], [-68, 14], [-57, 36], [-64, 56],
            [-38, -62], [-10, -58], [22, -60], [48, -56],
            [74, -48], [78, -12], [75, 24], [79, 52],
            [-42, 60], [-14, 58], [18, 62], [46, 57]
        ];

        treeSpots.forEach(([tx, tz], idx) => {
            const tree = new THREE.Group();
            const sc = 0.9 + (idx % 3) * 0.25;
            tree.position.set(tx, 0, tz);
            tree.scale.setScalar(sc);

            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 3.2, 8), trunkMat);
            trunk.position.y = 1.6;
            trunk.castShadow = true;
            tree.add(trunk);

            const mat = leafMats[idx % leafMats.length];
            const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 1), mat);
            crown1.position.y = 4.1;
            crown1.castShadow = true;
            tree.add(crown1);

            const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 1), mat);
            crown2.position.set(0.9, 5.2, 0.5);
            crown2.castShadow = true;
            tree.add(crown2);

            this.scene.add(tree);
        });
    }

    setupFarmAndHouse() {
        const wallCream = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 });
        const barnRed = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.78 });
        const roofTile = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.82 });
        const roofDark = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 });
        const woodTrim = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
        const windowWarm = new THREE.MeshBasicMaterial({ color: 0xfef08a });
        const siloMetal = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.65, roughness: 0.32 });
        const hayMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.92 });

        const barnGroup = new THREE.Group();
        barnGroup.position.set(34, 0, -64);
        barnGroup.rotation.y = -0.25;

        const barnBody = new THREE.Mesh(new THREE.BoxGeometry(11, 6.2, 8.5), barnRed);
        barnBody.position.y = 3.1;
        barnBody.castShadow = barnBody.receiveShadow = true;
        barnGroup.add(barnBody);

        const barnRoof = new THREE.Mesh(new THREE.ConeGeometry(7.9, 3.8, 4), roofDark);
        barnRoof.position.y = 8.0;
        barnRoof.rotation.y = Math.PI / 4;
        barnRoof.scale.set(1.05, 1, 0.82);
        barnRoof.castShadow = true;
        barnGroup.add(barnRoof);

        const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.8, 0.25), woodTrim);
        doorFrame.position.set(0, 1.9, 4.3);
        barnGroup.add(doorFrame);

        const doorInner = new THREE.Mesh(new THREE.BoxGeometry(3.1, 3.4, 0.3), barnRed);
        doorInner.position.set(0, 1.85, 4.32);
        barnGroup.add(doorInner);

        const siloBody = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 11.5, 20), siloMetal);
        siloBody.position.set(7.4, 5.75, -1.2);
        siloBody.castShadow = true;
        barnGroup.add(siloBody);

        const siloDome = new THREE.Mesh(new THREE.SphereGeometry(2.1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), siloMetal);
        siloDome.position.set(7.4, 11.5, -1.2);
        barnGroup.add(siloDome);

        for (const [hx, hy, hz, rot] of [[-7.2, 0.75, 2.5, 0.2], [-6.5, 0.75, 4.3, -0.4], [-6.9, 2.1, 3.4, 0.1]]) {
            const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.5, 14), hayMat);
            bale.rotation.z = Math.PI / 2;
            bale.rotation.y = rot;
            bale.position.set(hx, hy, hz);
            bale.castShadow = true;
            barnGroup.add(bale);
        }
        this.scene.add(barnGroup);

        const houseGroup = new THREE.Group();
        houseGroup.position.set(74, 0, -28);
        houseGroup.rotation.y = -Math.PI / 2;

        const houseBody = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.6, 6.8), wallCream);
        houseBody.position.y = 2.3;
        houseBody.castShadow = houseBody.receiveShadow = true;
        houseGroup.add(houseBody);

        const houseRoof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 3.0, 4), roofTile);
        houseRoof.position.y = 6.0;
        houseRoof.rotation.y = Math.PI / 4;
        houseRoof.scale.set(1.05, 1, 0.88);
        houseRoof.castShadow = true;
        houseGroup.add(houseRoof);

        const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.4, 0.9), roofTile);
        chimney.position.set(2.2, 6.4, -1.0);
        houseGroup.add(chimney);

        const houseDoor = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.4, 0.2), roofTile);
        houseDoor.position.set(0, 1.2, 3.45);
        houseGroup.add(houseDoor);

        for (const wx of [-2.3, 2.3]) {
            const win = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.2), windowWarm);
            win.position.set(wx, 2.5, 3.42);
            houseGroup.add(win);
        }
        this.scene.add(houseGroup);

        const driveway = new THREE.Mesh(
            new THREE.PlaneGeometry(8.5, 4.8),
            new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.95 })
        );
        driveway.rotation.x = -Math.PI / 2;
        driveway.position.set(70.5, -0.01, -20.5);
        driveway.receiveShadow = true;
        this.scene.add(driveway);

        const pickupGroup = new THREE.Group();
        pickupGroup.position.set(72.5, 0, -20.5);
        pickupGroup.rotation.y = -Math.PI / 2;

        const truckPaint = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.35, roughness: 0.4 });
        const bedDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
        const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.15 });
        const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
        const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

        const frame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.65, 5.4), truckPaint);
        frame.position.set(0, 0.78, 0);
        frame.castShadow = true;
        pickupGroup.add(frame);

        const hood = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.55, 1.55), truckPaint);
        hood.position.set(0, 1.25, 1.85);
        hood.castShadow = true;
        pickupGroup.add(hood);

        const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.25, 1.05, 1.65), truckPaint);
        cabin.position.set(0, 1.62, 0.35);
        cabin.castShadow = true;
        pickupGroup.add(cabin);

        const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 0.75), glassMat);
        windshield.position.set(0, 1.68, 1.19);
        windshield.rotation.x = -0.2;
        pickupGroup.add(windshield);

        const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.15, 2.2), bedDark);
        bedFloor.position.set(0, 1.12, -1.55);
        pickupGroup.add(bedFloor);

        for (const sx of [-1.08, 1.08]) {
            const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.68, 2.25), truckPaint);
            sideWall.position.set(sx, 1.42, -1.55);
            sideWall.castShadow = true;
            pickupGroup.add(sideWall);
        }

        const tailgate = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.68, 0.18), truckPaint);
        tailgate.position.set(0, 1.42, -2.62);
        tailgate.castShadow = true;
        pickupGroup.add(tailgate);

        const cargoHay = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.72, 1.65), hayMat);
        cargoHay.position.set(0, 1.52, -1.55);
        cargoHay.castShadow = true;
        pickupGroup.add(cargoHay);

        for (const bz of [2.75, -2.75]) {
            const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.24, 0.2), chromeMat);
            bumper.position.set(0, 0.62, bz);
            pickupGroup.add(bumper);
        }

        for (const hx of [-0.82, 0.82]) {
            const light = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.08), headlightMat);
            light.position.set(hx, 1.15, 2.66);
            pickupGroup.add(light);
        }

        for (const [wx, wz] of [[-1.18, 1.75], [1.18, 1.75], [-1.18, -1.65], [1.18, -1.65]]) {
            const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.38, 18), wheelMat);
            tire.rotation.z = Math.PI / 2;
            tire.position.set(wx, 0.54, wz);
            tire.castShadow = true;
            pickupGroup.add(tire);

            const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.4, 12), chromeMat);
            rim.rotation.z = Math.PI / 2;
            rim.position.set(wx, 0.54, wz);
            pickupGroup.add(rim);
        }
        this.scene.add(pickupGroup);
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

    setupAnimals() {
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

    onPlanetUpdate(frameDt) {
        this.decorTime += frameDt;

        if (this.cornActive) {
            if (this.cornGrowth < 1) {
                this.cornGrowth = Math.min(1, this.cornGrowth + frameDt * 0.65);
            }
            this.updateCornMatrices(this.cornGrowth, this.decorTime);
        }

        for (let i = this.celebrationParticles.length - 1; i >= 0; i--) {
            const p = this.celebrationParticles[i];
            p.life += frameDt;
            p.vy -= 14 * frameDt;
            p.mesh.position.x += p.vx * frameDt;
            p.mesh.position.y += p.vy * frameDt;
            p.mesh.position.z += p.vz * frameDt;
            p.mesh.rotation.x += p.rotSpeed * frameDt;
            p.mesh.rotation.y += p.rotSpeed * frameDt;
            p.mesh.material.opacity = Math.max(0, 1 - p.life / p.maxLife);

            if (p.life >= p.maxLife) {
                this.scene.remove(p.mesh);
                p.mesh.material.dispose();
                this.celebrationParticles.splice(i, 1);
            }
        }

        for (const a of this.animals) {
            const t = this.decorTime * a.speed + a.phase;
            a.group.position.x = a.baseX + Math.cos(t) * a.roamRadius;
            a.group.position.z = a.baseZ + Math.sin(t) * a.roamRadius;
            a.group.rotation.y = a.baseRot + Math.sin(t * 0.8) * 0.18;
            a.headPivot.rotation.x = Math.max(0, Math.sin(this.decorTime * 0.9 + a.phase)) * 0.32;
        }
    }
}