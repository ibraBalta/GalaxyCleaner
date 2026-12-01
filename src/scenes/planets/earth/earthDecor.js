import * as THREE from 'three';

export function setupEarthCountryside(scene) {
    const outerGrass = new THREE.Mesh(
        new THREE.PlaneGeometry(480, 480),
        new THREE.MeshStandardMaterial({ color: 0x4d7c3f, roughness: 0.95 })
    );
    outerGrass.rotation.x = -Math.PI / 2;
    outerGrass.position.y = -0.05;
    outerGrass.receiveShadow = true;
    scene.add(outerGrass);

    const gateTrack = new THREE.Mesh(
        new THREE.PlaneGeometry(16, 6.2),
        new THREE.MeshStandardMaterial({ color: 0x6b533b, roughness: 0.96 })
    );
    gateTrack.rotation.x = -Math.PI / 2;
    gateTrack.position.set(51.5, -0.025, 0);
    gateTrack.receiveShadow = true;
    scene.add(gateTrack);

    const roadMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 260), roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(62, -0.02, 0);
    road.receiveShadow = true;
    scene.add(road);

    const lineMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (let z = -120; z <= 120; z += 9) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 3.6), lineMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(62, -0.01, z);
        scene.add(dash);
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
        scene.add(hill);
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

        scene.add(tree);
    });
}

export function setupEarthFarmAndHouse(scene) {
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
    scene.add(barnGroup);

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
    scene.add(houseGroup);

    const driveway = new THREE.Mesh(
        new THREE.PlaneGeometry(8.5, 4.8),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.95 })
    );
    driveway.rotation.x = -Math.PI / 2;
    driveway.position.set(70.5, -0.01, -20.5);
    driveway.receiveShadow = true;
    scene.add(driveway);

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
    scene.add(pickupGroup);
}
