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
    const style = cfg.fenceStyle || 'wood';

    if (style !== 'none') {
        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(len, len),
            new THREE.MeshStandardMaterial({ color: cfg.groundColor, roughness: cfg.groundRoughness })
        );
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        scene.add(ground);
    }

    if (style === 'none') {
        return;
    }

    if (style === 'canyon') {
        const rand = createSeededRandom(9421);
        const wallGroup = new THREE.Group();

        const baseMat = new THREE.MeshStandardMaterial({
            color: cfg.wallBaseColor ?? 0x5c2010,
            roughness: 0.96,
            flatShading: true
        });
        const topMat = new THREE.MeshStandardMaterial({
            color: cfg.wallTopColor ?? 0x82311a,
            roughness: 0.94,
            flatShading: true
        });
        const rockGeo = new THREE.DodecahedronGeometry(1, 1);

        const baseH = 4.2;
        const southBaseH = 0.35;
        const baseThick = 6.0;
        const bankOffset = half + baseThick * 0.5;
        const bankH = new THREE.BoxGeometry(len + baseThick * 2, baseH, baseThick);
        const southBankH = new THREE.BoxGeometry(len + baseThick * 2, southBaseH, baseThick);
        const bankV = new THREE.BoxGeometry(baseThick, baseH, len);

        for (const [geo, x, z, h] of [
            [bankH, 0, -bankOffset, baseH],
            [southBankH, 0, bankOffset, southBaseH],
            [bankV, -bankOffset, 0, baseH],
            [bankV, bankOffset, 0, baseH]
        ]) {
            const m = new THREE.Mesh(geo, baseMat);
            m.position.set(x, h * 0.5 - 0.1, z);
            m.receiveShadow = true;
            wallGroup.add(m);
        }

        const step = 3.2;
        const placeCliffSegment = (pos, wallDir, isXWall) => {
            const isSouthWall = isXWall && wallDir === 1;
            const heightScale = isSouthWall ? 0.12 : 1;

            const h1 = (5.5 + rand() * 3.8) * heightScale;
            const along1 = 2.6 + rand() * 1.4;
            const depth1 = 2.6 + rand() * 1.2;
            const out1 = half + depth1 * 0.95 + rand() * 0.4;
            const boulder1 = new THREE.Mesh(rockGeo, baseMat);
            boulder1.position.set(
                isXWall ? pos + (rand() - 0.5) * 0.6 : wallDir * out1,
                h1 * 0.42,
                isXWall ? wallDir * out1 : pos + (rand() - 0.5) * 0.6
            );
            boulder1.scale.set(isXWall ? along1 : depth1, h1 * 0.55, isXWall ? depth1 : along1);
            boulder1.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI, (rand() - 0.5) * 0.25);
            boulder1.castShadow = boulder1.receiveShadow = true;
            wallGroup.add(boulder1);

            if (isSouthWall) return;

            const h2 = 7.5 + rand() * 5.0;
            const along2 = 3.2 + rand() * 1.8;
            const depth2 = 3.2 + rand() * 1.4;
            const out2 = half + 1.8 + depth2 * 0.95 + rand() * 0.5;
            const boulder2 = new THREE.Mesh(rockGeo, topMat);
            boulder2.position.set(
                isXWall ? pos + (rand() - 0.5) * 0.8 : wallDir * out2,
                h2 * 0.48,
                isXWall ? wallDir * out2 : pos + (rand() - 0.5) * 0.8
            );
            boulder2.scale.set(isXWall ? along2 : depth2, h2 * 0.6, isXWall ? depth2 : along2);
            boulder2.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI, (rand() - 0.5) * 0.3);
            boulder2.castShadow = boulder2.receiveShadow = true;
            wallGroup.add(boulder2);
        };

        for (let i = -half - 3; i <= half + 3; i += step) {
            placeCliffSegment(i, -1, true);
            placeCliffSegment(i, 1, true);
            placeCliffSegment(i, -1, false);
            placeCliffSegment(i, 1, false);
        }

        scene.add(wallGroup);
        return;
    }

    const hasRightGate = style === 'wood_gate';
    const gateHalfGap = 4.5;

    const fence = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({ color: cfg.fencePostColor, roughness: 0.8 });
    const railMat = new THREE.MeshStandardMaterial({ color: cfg.fenceRailColor, roughness: 0.75 });
    const postGeo = new THREE.BoxGeometry(0.6, 2.4, 0.6);

    for (let i = -half; i <= half; i += 3) {
        const spots = [[i, -half], [i, half], [-half, i]];
        if (!hasRightGate || Math.abs(i) > gateHalfGap + 0.1) {
            spots.push([half, i]);
        }
        for (const [x, z] of spots) {
            const p = new THREE.Mesh(postGeo, postMat);
            p.position.set(x, 1.2, z);
            p.castShadow = p.receiveShadow = true;
            fence.add(p);
        }
    }

    const railH = new THREE.BoxGeometry(len, 0.25, 0.2);
    const railV = new THREE.BoxGeometry(0.2, 0.25, len);
    const sideSegLen = half - gateHalfGap;
    const railVGateSeg = hasRightGate ? new THREE.BoxGeometry(0.2, 0.25, sideSegLen) : null;

    for (const y of [0.8, 1.8]) {
        for (const [geo, x, z] of [[railH, 0, -half], [railH, 0, half], [railV, -half, 0]]) {
            const r = new THREE.Mesh(geo, railMat);
            r.position.set(x, y, z);
            r.castShadow = true;
            fence.add(r);
        }

        if (hasRightGate) {
            for (const zCenter of [-(gateHalfGap + sideSegLen * 0.5), gateHalfGap + sideSegLen * 0.5]) {
                const r = new THREE.Mesh(railVGateSeg, railMat);
                r.position.set(half, y, zCenter);
                r.castShadow = true;
                fence.add(r);
            }
        } else {
            const r = new THREE.Mesh(railV, railMat);
            r.position.set(half, y, 0);
            r.castShadow = true;
            fence.add(r);
        }
    }

    if (hasRightGate) {
        const hingeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.35 });
        const bigPostGeo = new THREE.BoxGeometry(0.95, 3.3, 0.95);
        const capGeo = new THREE.BoxGeometry(1.15, 0.25, 1.15);

        for (const gz of [-gateHalfGap, gateHalfGap]) {
            const bigPost = new THREE.Mesh(bigPostGeo, postMat);
            bigPost.position.set(half, 1.65, gz);
            bigPost.castShadow = bigPost.receiveShadow = true;
            fence.add(bigPost);

            const cap = new THREE.Mesh(capGeo, railMat);
            cap.position.set(half, 3.35, gz);
            cap.castShadow = true;
            fence.add(cap);
        }

        const leafWidth = gateHalfGap - 0.35;
        const buildGateLeaf = (hingeZ, dirZ, openAngle) => {
            const pivot = new THREE.Group();
            pivot.position.set(half, 0, hingeZ);
            pivot.rotation.y = openAngle;

            const stile1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.2, 0.25), postMat);
            stile1.position.set(0, 1.2, dirZ * 0.2);
            stile1.castShadow = true;
            pivot.add(stile1);

            const stile2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.0, 0.25), postMat);
            stile2.position.set(0, 1.15, dirZ * leafWidth);
            stile2.castShadow = true;
            pivot.add(stile2);

            for (const ry of [0.65, 1.35, 2.0]) {
                const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, leafWidth), railMat);
                bar.position.set(0, ry, dirZ * (leafWidth * 0.5));
                bar.castShadow = true;
                pivot.add(bar);
            }

            const diagLen = Math.hypot(leafWidth * 0.9, 1.25);
            const diag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, diagLen), railMat);
            diag.position.set(0, 1.32, dirZ * (leafWidth * 0.5));
            diag.rotation.x = dirZ * Math.atan2(1.25, leafWidth * 0.9);
            diag.castShadow = true;
            pivot.add(diag);

            for (const hy of [0.65, 2.0]) {
                const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.75), hingeMat);
                hinge.position.set(0, hy, dirZ * 0.38);
                pivot.add(hinge);
            }

            fence.add(pivot);
        };

        buildGateLeaf(-gateHalfGap, 1, -0.48);
        buildGateLeaf(gateHalfGap, -1, 0.36);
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