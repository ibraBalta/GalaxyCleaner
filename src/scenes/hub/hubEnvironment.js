import * as THREE from 'three';

function createScreenTexture(accentHex, title) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 160;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#06101f';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 244, 148);
    ctx.fillStyle = accentHex;
    ctx.fillRect(18, 18, 95, 14);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.fillRect(18, 44, 130, 52);
    ctx.fillRect(160, 44, 78, 96);
    for (let b = 0; b < 5; b++) {
        ctx.fillStyle = accentHex;
        ctx.fillRect(26 + b * 24, 88 - (b % 3 + 1) * 12, 14, (b % 3 + 1) * 12);
    }
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(title, 20, 122);
    return new THREE.CanvasTexture(c);
}

export function buildHubEnvironment(scene, platformHalfWidth, platformHalfDepth) {
    const thrusters = [];
    const holoRings = [];

    scene.add(new THREE.AmbientLight(0xdbeafe, 1.05));
    const dir = new THREE.DirectionalLight(0xe0f2fe, 1.75);
    dir.position.set(20, 38, 22);
    scene.add(dir);

    const portalRimLight = new THREE.DirectionalLight(0x93c5fd, 0.95);
    portalRimLight.position.set(-15, 18, -32);
    scene.add(portalRimLight);

    for (const [col, int, dist, x, y, z] of [
        [0x38bdf8, 2.4, 52, -24, 7, 0],
        [0xffffff, 2.8, 42, 24, 5.2, 0],
        [0x34d399, 2.2, 48, -28, 7, -18],
        [0x93c5fd, 1.6, 44, 0, 10, 4],
        [0x0ea5e9, 2.6, 42, 0, 4, 28]
    ]) {
        const pt = new THREE.PointLight(col, int, dist);
        pt.position.set(x, y, z);
        scene.add(pt);
    }

    const makeStars = (count, spread, ySpread, size, opacity = 1, spiral = false) => {
        const geo = new THREE.BufferGeometry();
        const pos = new Float32Array(count * 3);
        const col = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            if (spiral) {
                const d = Math.random() * 48;
                const a = (i % 3) * ((Math.PI * 2) / 3) + d * 0.14 + (Math.random() - 0.5) * 0.5;
                pos.set([Math.cos(a) * d, (Math.random() - 0.5) * 3, Math.sin(a) * d], i * 3);
                const m = d / 48;
                col.set([0.4 + m * 0.5, 0.2 + (1 - m) * 0.6, 0.95], i * 3);
            } else {
                let x, z;
                do {
                    x = (Math.random() - 0.5) * spread;
                    z = (Math.random() - 0.5) * spread;
                } while (Math.abs(x) < platformHalfWidth + 14 && Math.abs(z) < platformHalfDepth + 14);
                pos.set([x, (Math.random() - 0.35) * ySpread, z], i * 3);
                const t = Math.random();
                col.set([t > 0.7 ? 0.75 : 1, t > 0.3 ? 0.88 : 0.96, 1], i * 3);
            }
        }
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size, vertexColors: true, transparent: opacity < 1, opacity }));
        if (spiral) {
            pts.position.set(-78, -16, -88);
            pts.rotation.x = 0.28;
        }
        scene.add(pts);
        return pts;
    };

    const stars = makeStars(3200, 380, 120, 0.72);
    const galaxy = makeStars(2000, 0, 0, 0.78, 0.88, true);

    const sizeX = platformHalfWidth * 2;
    const sizeZ = platformHalfDepth * 2;
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.65 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x293952, roughness: 0.45, metalness: 0.48 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 });
    const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.25 });
    const neonCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.22,
        transparent: true,
        opacity: 0.14,
        roughness: 0.08,
        metalness: 0.1,
        side: THREE.DoubleSide,
        depthWrite: false
    });
    const roofGlassMat = new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.12,
        transparent: true,
        opacity: 0.07,
        roughness: 0.05,
        metalness: 0.05,
        side: THREE.DoubleSide,
        depthWrite: false
    });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(sizeX, 1.3, sizeZ), hullMat);
    hull.position.y = -0.65;
    scene.add(hull);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(sizeX - 4.4, 0.08, sizeZ - 4.4), deckMat);
    deck.position.y = 0.04;
    scene.add(deck);

    const spawnMat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide
    });
    const spawnDisc = new THREE.Mesh(new THREE.CircleGeometry(2.3, 48), spawnMat);
    spawnDisc.rotation.x = -Math.PI / 2;
    spawnDisc.position.set(0, 0.09, 7);
    scene.add(spawnDisc);

    const spawnOuterRing = new THREE.Mesh(new THREE.RingGeometry(3.05, 3.28, 48), spawnMat);
    spawnOuterRing.rotation.x = -Math.PI / 2;
    spawnOuterRing.position.set(0, 0.09, 7);
    scene.add(spawnOuterRing);

    const t = 0.75, h = 0.65;
    const pX = platformHalfWidth - t / 2;
    const pZ = platformHalfDepth - t / 2;
    for (const [w, d, x, z] of [
        [sizeX, t, 0, -pZ],
        [sizeX, t, 0, pZ],
        [t, sizeZ, -pX, 0],
        [t, sizeZ, pX, 0]
    ]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMat);
        rail.position.set(x, h / 2, z);
        scene.add(rail);
        const neon = new THREE.Mesh(new THREE.BoxGeometry(w > d ? w - 1.2 : 0.16, 0.09, d > w ? d - 1.2 : 0.16), neonCyan);
        neon.position.set(x, h + 0.04, z);
        scene.add(neon);
    }

    const glassH = 9.5;
    const tilt = 0.22;
    const topOffset = Math.sin(tilt) * glassH;
    const wallH = Math.cos(tilt) * glassH;
    const colHalf = 1.4;
    const spanX = (pX - colHalf) * 2;
    const spanZ = (pZ - colHalf) * 2;

    const addGlassWall = (w, x, z, rotY, ribsCount) => {
        const wallGroup = new THREE.Group();
        wallGroup.position.set(x, 0.65, z);
        wallGroup.rotation.y = rotY;

        const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, glassH), glassMat);
        pane.position.set(0, wallH / 2, topOffset / 2);
        pane.rotation.x = tilt;
        wallGroup.add(pane);

        const topBeam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.48, 0.6), darkTrimMat);
        topBeam.position.set(0, wallH, topOffset);
        wallGroup.add(topBeam);

        const topNeon = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.09, 0.64), neonCyan);
        topNeon.position.set(0, wallH - 0.23, topOffset);
        wallGroup.add(topNeon);

        for (let r = 1; r < ribsCount; r++) {
            const rx = -w / 2 + (w / ribsCount) * r;
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.32, glassH, 0.4), frameMat);
            rib.position.set(rx, wallH / 2, topOffset / 2);
            rib.rotation.x = tilt;
            wallGroup.add(rib);
        }

        for (const ratio of [0.35, 0.72]) {
            const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.22), frameMat);
            bar.position.set(0, wallH * ratio, topOffset * ratio);
            wallGroup.add(bar);
        }

        scene.add(wallGroup);
    };

    addGlassWall(spanX, 0, -pZ, 0, 8);
    addGlassWall(spanX, 0, pZ, Math.PI, 8);
    addGlassWall(spanZ, -pX, 0, Math.PI / 2, 6);
    addGlassWall(spanZ, pX, 0, -Math.PI / 2, 6);

    const colSize = 2.8;
    const colTotalH = 0.65 + wallH + 0.35;
    const colOffsetX = platformHalfWidth - colSize / 2 + 0.15;
    const colOffsetZ = platformHalfDepth - colSize / 2 + 0.15;

    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const cx = sx * colOffsetX;
        const cz = sz * colOffsetZ;

        const shaft = new THREE.Mesh(new THREE.BoxGeometry(colSize, colTotalH, colSize), darkTrimMat);
        shaft.position.set(cx, colTotalH / 2, cz);
        scene.add(shaft);

        const plinth = new THREE.Mesh(new THREE.BoxGeometry(colSize + 0.55, 1.3, colSize + 0.55), frameMat);
        plinth.position.set(cx, 0.65, cz);
        scene.add(plinth);

        const capital = new THREE.Mesh(new THREE.BoxGeometry(colSize + 0.65, 0.85, colSize + 0.65), frameMat);
        capital.position.set(cx, colTotalH - 0.3, cz);
        scene.add(capital);

        const neonVert = new THREE.Mesh(new THREE.BoxGeometry(0.28, colTotalH - 1.8, 0.28), neonCyan);
        neonVert.position.set(cx - sx * (colSize / 2 - 0.05), colTotalH / 2, cz - sz * (colSize / 2 - 0.05));
        scene.add(neonVert);
    }

    const roofY = 0.65 + wallH;
    const rimW = 3.2;
    const outerEdgeX = pX - topOffset;
    const outerEdgeZ = pZ - topOffset;
    const innerEdgeX = outerEdgeX - rimW;
    const innerEdgeZ = outerEdgeZ - rimW;
    const frameSpanX = innerEdgeX * 2 + 0.25;
    const frameSpanZ = innerEdgeZ * 2 + 0.25;

    for (const [gw, gd, gx, gz, fx, fz, fw, fd] of [
        [spanX, rimW, 0, -(outerEdgeZ - rimW / 2), 0, -innerEdgeZ, frameSpanX, 0.28],
        [spanX, rimW, 0, (outerEdgeZ - rimW / 2), 0, innerEdgeZ, frameSpanX, 0.28],
        [rimW, spanZ, -(outerEdgeX - rimW / 2), 0, -innerEdgeX, 0, 0.28, frameSpanZ],
        [rimW, spanZ, (outerEdgeX - rimW / 2), 0, innerEdgeX, 0, 0.28, frameSpanZ]
    ]) {
        const roofGlass = new THREE.Mesh(new THREE.PlaneGeometry(gw, gd), roofGlassMat);
        roofGlass.rotation.x = Math.PI / 2;
        roofGlass.position.set(gx, roofY, gz);
        scene.add(roofGlass);

        const innerFrame = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.26, fd), frameMat);
        innerFrame.position.set(fx, roofY, fz);
        scene.add(innerFrame);
    }

    for (const tx of [-24, -12, 0, 12, 24]) {
        const housing = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.0, 2.2, 20), darkTrimMat);
        housing.rotation.x = Math.PI / 2;
        housing.position.set(tx, -0.2, platformHalfDepth + 1.0);
        scene.add(housing);

        const core = new THREE.Mesh(new THREE.CircleGeometry(1.35, 24), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
        core.position.set(tx, -0.2, platformHalfDepth + 2.12);
        scene.add(core);
        thrusters.push(core);
    }

    const screenTexLeft = createScreenTexture('#38bdf8', 'NAV // SECTOR 01');
    const screenTexRight = createScreenTexture('#34d399', 'SYS // TELEMETRY');

    for (const [cx, cz, rot] of [[-12, -10.5, 0.22], [12, -10.5, -0.22]]) {
        const pcStation = new THREE.Group();
        pcStation.position.set(cx, 0.08, cz);
        pcStation.rotation.y = rot;
        pcStation.scale.setScalar(1.38);

        const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.45), frameMat);
        deskTop.position.set(0, 1.05, 0);
        pcStation.add(deskTop);

        const deskTrim = new THREE.Mesh(new THREE.BoxGeometry(3.44, 0.05, 1.49), neonCyan);
        deskTrim.position.set(0, 1.05, 0);
        pcStation.add(deskTrim);

        for (const lx of [-1.45, 1.45]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, 1.25), darkTrimMat);
            leg.position.set(lx, 0.525, 0);
            pcStation.add(leg);
        }

        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.92, 0.95), darkTrimMat);
        tower.position.set(1.32, 1.58, -0.08);
        pcStation.add(tower);

        const towerLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), neonCyan);
        towerLed.position.set(1.12, 1.58, 0.39);
        pcStation.add(towerLed);

        const matPad = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.02, 0.52), darkTrimMat);
        matPad.position.set(-0.2, 1.13, 0.34);
        pcStation.add(matPad);

        const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.04, 0.32), frameMat);
        keyboard.position.set(-0.35, 1.15, 0.34);
        pcStation.add(keyboard);

        const keyGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.24), neonCyan);
        keyGlow.rotation.x = -Math.PI / 2;
        keyGlow.position.set(-0.35, 1.175, 0.34);
        pcStation.add(keyGlow);

        const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.24), frameMat);
        mouse.position.set(0.35, 1.15, 0.34);
        pcStation.add(mouse);

        const addMonitor = (mx, mz, mRotY, tex) => {
            const monGroup = new THREE.Group();
            monGroup.position.set(mx, 1.12, mz);
            monGroup.rotation.y = mRotY;

            const foot = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.36), darkTrimMat);
            foot.position.y = 0.025;
            monGroup.add(foot);

            const neck = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.12), darkTrimMat);
            neck.position.set(0, 0.26, -0.06);
            monGroup.add(neck);

            const bezel = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.78, 0.08), darkTrimMat);
            bezel.position.set(0, 0.68, 0.02);
            monGroup.add(bezel);

            const display = new THREE.Mesh(
                new THREE.PlaneGeometry(1.22, 0.68),
                new THREE.MeshBasicMaterial({ map: tex })
            );
            display.position.set(0, 0.68, 0.065);
            monGroup.add(display);
            holoRings.push(display);

            pcStation.add(monGroup);
        };

        addMonitor(-0.78, -0.26, 0.22, screenTexLeft);
        addMonitor(0.45, -0.28, -0.18, screenTexRight);

        scene.add(pcStation);
    }

    return { stars, galaxy, thrusters, holoRings };
}
