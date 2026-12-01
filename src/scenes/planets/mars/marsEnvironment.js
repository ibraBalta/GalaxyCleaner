import * as THREE from 'three';

export function setupOuterMarsScenery(scene, arenaHalfSize) {
    const outerSceneryGroup = new THREE.Group();
    const half = arenaHalfSize || 45;
    const outerMin = half + 9.0;

    const distantMesaMat = new THREE.MeshStandardMaterial({
        color: 0x692311,
        roughness: 0.96,
        flatShading: true
    });
    const craterRimMat = new THREE.MeshStandardMaterial({
        color: 0x7a2b15,
        roughness: 0.94,
        flatShading: true
    });
    const solarPanelMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        metalness: 0.7,
        roughness: 0.25
    });
    const accentCyanMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    const mesaGeo = new THREE.DodecahedronGeometry(1, 1);
    const mesaSpots = [
        [-outerMin - 8, -outerMin - 6, 9, 7, 8],
        [outerMin + 10, -outerMin - 4, 11, 8.5, 9],
        [-outerMin - 12, outerMin + 12, 8.5, 5.5, 8],
        [outerMin + 12, outerMin + 14, 10, 6, 9],
        [0, -outerMin - 14, 14, 9, 7],
        [-outerMin - 16, 0, 8, 7.5, 12],
        [outerMin + 16, 4, 9.5, 7, 11]
    ];

    mesaSpots.forEach(([x, z, sx, sy, sz], idx) => {
        const mesa = new THREE.Mesh(mesaGeo, distantMesaMat);
        mesa.position.set(x, sy * 0.35, z);
        mesa.scale.set(sx, sy, sz);
        mesa.rotation.set(0.08 * (idx % 2 === 0 ? 1 : -1), idx * 0.9, 0.05);
        outerSceneryGroup.add(mesa);
    });

    const rimGeo = new THREE.TorusGeometry(1, 0.22, 8, 24);
    const craters = [
        [-outerMin - 4, 16, 4.2],
        [outerMin + 5, -18, 5.0],
        [18, -outerMin - 5, 3.8],
        [-22, -outerMin - 6, 4.6]
    ];

    craters.forEach(([x, z, r]) => {
        const rim = new THREE.Mesh(rimGeo, craterRimMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(x, 0.12, z);
        rim.scale.setScalar(r);
        outerSceneryGroup.add(rim);
    });

    const arrayCoords = [
        [-outerMin - 3, -14, 0.4],
        [outerMin + 3, -20, -0.5],
        [14, -outerMin - 3, 0.15]
    ];

    const panelGeo = new THREE.BoxGeometry(2.6, 0.08, 1.4);
    const mastGeo = new THREE.CylinderGeometry(0.08, 0.12, 1.3, 8);
    const tipGeo = new THREE.SphereGeometry(0.1, 8, 8);

    arrayCoords.forEach(([x, z, rotY]) => {
        const station = new THREE.Group();
        station.position.set(x, 0, z);
        station.rotation.y = rotY;

        const mast = new THREE.Mesh(mastGeo, solarPanelMat);
        mast.position.y = 0.65;
        station.add(mast);

        const panel = new THREE.Mesh(panelGeo, solarPanelMat);
        panel.position.set(0, 1.35, 0);
        panel.rotation.x = 0.42;
        station.add(panel);

        const tip = new THREE.Mesh(tipGeo, accentCyanMat);
        tip.position.set(0, 1.42, 0.72);
        station.add(tip);

        outerSceneryGroup.add(station);
    });

    scene.add(outerSceneryGroup);
    return outerSceneryGroup;
}

export function setupMarsProps(scene, arenaHalfSize, basePos, safeShipDistance) {
    const rocks = [];
    const half = arenaHalfSize || 42;
    const southClearStart = half - 8.0;

    const rockMainMat = new THREE.MeshStandardMaterial({
        color: 0x6b2714,
        roughness: 0.92,
        metalness: 0.1,
        flatShading: true
    });
    const rockAccentMat = new THREE.MeshStandardMaterial({
        color: 0x85341c,
        roughness: 0.88,
        metalness: 0.12,
        flatShading: true
    });
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);

    const rockSpots = [
        [-14, 14, 2.1],
        [18, -12, 2.5],
        [24, 18, 1.8],
        [-22, -8, 2.2],
        [8, 22, 1.9],
        [-4, -22, 2.0]
    ];

    for (let idx = 0; idx < rockSpots.length; idx++) {
        const [rx, rz, radius] = rockSpots[idx];
        if (rz + radius > southClearStart) continue;
        if (Math.hypot(rx - basePos.x, rz - basePos.z) < safeShipDistance + radius) continue;

        const cluster = new THREE.Group();
        cluster.position.set(rx, 0, rz);

        const mainH = radius * 1.1;
        const mainRock = new THREE.Mesh(rockGeo, rockMainMat);
        mainRock.position.set(0, mainH * 0.4, 0);
        mainRock.scale.set(radius * 0.96, mainH * 0.52, radius * 0.92);
        mainRock.rotation.set(0.18, idx * 1.1, -0.14);
        mainRock.castShadow = mainRock.receiveShadow = true;
        cluster.add(mainRock);

        for (let s = 0; s < 2; s++) {
            const ang = idx * 1.7 + s * 2.4;
            const dist = radius * 0.52;
            const subR = radius * (0.42 + s * 0.1);
            const subRock = new THREE.Mesh(rockGeo, rockAccentMat);
            subRock.position.set(Math.cos(ang) * dist, subR * 0.36, Math.sin(ang) * dist);
            subRock.scale.set(subR, subR * 0.62, subR * 0.9);
            subRock.rotation.set(0.3 * s, ang, 0.2);
            subRock.castShadow = subRock.receiveShadow = true;
            cluster.add(subRock);
        }

        scene.add(cluster);
        rocks.push({
            x: rx,
            z: rz,
            radius: radius * 0.92,
            height: mainH * 0.92
        });
    }

    return rocks;
}

export function setupMarsPerimeterBorders(scene, arenaHalfSize) {
    const borderBeacons = [];
    const half = arenaHalfSize || 42;
    const borderEdge = half - 0.5;
    const span = borderEdge * 2;

    const boulderDarkMat = new THREE.MeshStandardMaterial({
        color: 0x561f10,
        roughness: 0.95,
        metalness: 0.08,
        flatShading: true
    });
    const boulderLightMat = new THREE.MeshStandardMaterial({
        color: 0x7d2e17,
        roughness: 0.9,
        metalness: 0.1,
        flatShading: true
    });
    const strutMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.5,
        metalness: 0.72
    });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    const borderGroup = new THREE.Group();
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);
    const postGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.45, 8);
    const railGeo = new THREE.BoxGeometry(1, 0.14, 0.14);
    const lampGeo = new THREE.SphereGeometry(0.14, 8, 8);

    const addNaturalPost = (x, z, isCorner, isSouthSide) => {
        const group = new THREE.Group();
        group.position.set(x, 0, z);

        const baseScale = isCorner ? 0.85 : isSouthSide ? 0.35 : 0.92;
        const heightScale = isSouthSide && !isCorner ? 0.25 : 1;
        const mainStone = new THREE.Mesh(rockGeo, boulderDarkMat);
        mainStone.position.set(0, 0.42 * baseScale * heightScale, 0);
        mainStone.scale.set(0.68 * baseScale, 0.5 * baseScale * heightScale, 0.65 * baseScale);
        mainStone.rotation.set(0.2, x * 0.3 + z * 0.2, -0.15);
        mainStone.castShadow = mainStone.receiveShadow = true;
        group.add(mainStone);

        if (!isSouthSide || isCorner) {
            const sideStone = new THREE.Mesh(rockGeo, boulderLightMat);
            sideStone.position.set(0.24 * baseScale, 0.22 * baseScale, -0.2 * baseScale);
            sideStone.scale.set(0.4 * baseScale, 0.3 * baseScale, 0.38 * baseScale);
            sideStone.rotation.set(-0.1, z * 0.5, 0.25);
            sideStone.castShadow = sideStone.receiveShadow = true;
            group.add(sideStone);

            const post = new THREE.Mesh(postGeo, strutMat);
            post.position.y = 0.85;
            post.castShadow = true;
            group.add(post);

            const lamp = new THREE.Mesh(lampGeo, beaconMat);
            lamp.position.y = 1.68;
            group.add(lamp);

            borderBeacons.push({ lamp, phase: (x + z) * 0.15 });
        }

        borderGroup.add(group);
    };

    const segments = 6;
    const step = span / segments;

    for (let i = 0; i <= segments; i++) {
        const pos = -borderEdge + i * step;
        const isEnd = i === 0 || i === segments;
        addNaturalPost(pos, -borderEdge, isEnd, false);
        addNaturalPost(pos, borderEdge, isEnd, true);
    }

    for (let i = 1; i < segments; i++) {
        const pos = -borderEdge + i * step;
        addNaturalPost(-borderEdge, pos, false, false);
        addNaturalPost(borderEdge, pos, false, false);
    }

    const addContinuousRailSide = (x1, z1, x2, z2, heights) => {
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        const midX = (x1 + x2) * 0.5;
        const midZ = (z1 + z2) * 0.5;
        const angle = Math.atan2(dx, dz) + Math.PI / 2;

        for (const h of heights) {
            const rail = new THREE.Mesh(railGeo, strutMat);
            rail.position.set(midX, h, midZ);
            rail.rotation.y = angle;
            rail.scale.x = len;
            rail.castShadow = true;
            borderGroup.add(rail);
        }
    };

    addContinuousRailSide(-borderEdge, -borderEdge, borderEdge, -borderEdge, [0.7, 1.3]);
    addContinuousRailSide(-borderEdge, -borderEdge, -borderEdge, borderEdge, [0.7, 1.3]);
    addContinuousRailSide(borderEdge, -borderEdge, borderEdge, borderEdge, [0.7, 1.3]);

    scene.add(borderGroup);
    return borderBeacons;
}
