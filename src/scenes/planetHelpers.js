import * as THREE from 'three';

export function createSeededRandom(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function encodeBitset(activeArr) {
    const bytes = new Uint8Array(Math.ceil(activeArr.length / 8));
    for (let i = 0; i < activeArr.length; i++) {
        if (activeArr[i]) bytes[i >> 3] |= (1 << (i & 7));
    }
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
}

export function decodeBitset(base64, count) {
    try {
        const bin = atob(base64);
        const arr = new Uint8Array(count);
        for (let i = 0; i < count; i++) {
            const b = i >> 3;
            if (b < bin.length) arr[i] = (bin.charCodeAt(b) >> (i & 7)) & 1;
        }
        return arr;
    } catch {
        return null;
    }
}

export function buildPlanetArena(scene, cfg) {
    const half = cfg.arenaHalfSize;
    const len = half * 2;

    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(len, len),
        new THREE.MeshStandardMaterial({ color: cfg.groundColor, roughness: cfg.groundRoughness })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const fence = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({ color: cfg.fencePostColor, roughness: 0.8 });
    const railMat = new THREE.MeshStandardMaterial({ color: cfg.fenceRailColor, roughness: 0.75 });
    const postGeo = new THREE.BoxGeometry(0.6, 2.4, 0.6);

    for (let i = -half; i <= half; i += 3) {
        for (const [x, z] of [[i, -half], [i, half], [-half, i], [half, i]]) {
            const p = new THREE.Mesh(postGeo, postMat);
            p.position.set(x, 1.2, z);
            p.castShadow = p.receiveShadow = true;
            fence.add(p);
        }
    }

    const railH = new THREE.BoxGeometry(len, 0.25, 0.2);
    const railV = new THREE.BoxGeometry(0.2, 0.25, len);
    for (const y of [0.8, 1.8]) {
        for (const [geo, x, z] of [[railH, 0, -half], [railH, 0, half], [railV, -half, 0], [railV, half, 0]]) {
            const r = new THREE.Mesh(geo, railMat);
            r.position.set(x, y, z);
            r.castShadow = true;
            fence.add(r);
        }
    }
    scene.add(fence);
}

export function buildShipBase(scene, { basePos, baseRadius, padRingColor, shipAccentColor }) {
    const group = new THREE.Group();
    group.position.copy(basePos);

    const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(baseRadius, baseRadius + 0.5, 0.2, 48),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.45 })
    );
    pad.position.y = 0.1;
    pad.receiveShadow = true;
    group.add(pad);

    const innerPad = new THREE.Mesh(
        new THREE.CylinderGeometry(baseRadius - 0.8, baseRadius - 0.8, 0.22, 48),
        new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.55, roughness: 0.5 })
    );
    innerPad.position.y = 0.11;
    innerPad.receiveShadow = true;
    group.add(innerPad);

    const ring = new THREE.Mesh(
        new THREE.RingGeometry(baseRadius - 0.55, baseRadius - 0.15, 48),
        new THREE.MeshBasicMaterial({ color: padRingColor, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.24;
    group.add(ring);

    const holeVoid = new THREE.Mesh(new THREE.CircleGeometry(1.7, 32), new THREE.MeshBasicMaterial({ color: 0x030712 }));
    holeVoid.rotation.x = -Math.PI / 2;
    holeVoid.position.y = 0.23;
    holeVoid.scale.set(0.01, 0.01, 1);
    group.add(holeVoid);

    const holeRim = new THREE.Mesh(
        new THREE.RingGeometry(1.55, 1.9, 32),
        new THREE.MeshBasicMaterial({ color: padRingColor, side: THREE.DoubleSide })
    );
    holeRim.rotation.x = -Math.PI / 2;
    holeRim.position.y = 0.25;
    holeRim.scale.set(0.01, 0.01, 1);
    group.add(holeRim);

    const ship = new THREE.Group();
    ship.position.set(-5.2, 0.2, -5.2);
    ship.rotation.y = Math.PI / 4;

    const hullMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.25 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 });
    const glowMat = new THREE.MeshBasicMaterial({ color: shipAccentColor });

    const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.8, 4.6, 16), hullMat);
    hull.rotation.x = Math.PI / 2;
    hull.position.y = 1.9;
    hull.castShadow = true;
    ship.add(hull);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.0, 16), darkMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.9, 3.3);
    nose.castShadow = true;
    ship.add(nose);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.45, 0.9), glowMat);
    visor.position.set(0, 2.45, 2.1);
    ship.add(visor);

    const wings = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.25, 1.8), darkMat);
    wings.position.set(0, 1.7, -0.5);
    wings.castShadow = true;
    ship.add(wings);

    for (const rx of [-1.1, 1.1]) {
        const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 0.9, 12), darkMat);
        thruster.rotation.x = Math.PI / 2;
        thruster.position.set(rx, 1.8, -2.5);
        ship.add(thruster);

        const core = new THREE.Mesh(new THREE.CircleGeometry(0.45, 12), glowMat);
        core.rotation.y = Math.PI;
        core.position.set(rx, 1.8, -2.96);
        ship.add(core);
    }

    for (const [lx, lz] of [[-1.5, 1.2], [1.5, 1.2], [-1.5, -1.5], [1.5, -1.5]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.3, 8), darkMat);
        leg.position.set(lx, 0.65, lz);
        leg.castShadow = true;
        ship.add(leg);
    }

    group.add(ship);
    scene.add(group);
    return { holeVoid, holeRim };
}