import * as THREE from 'three';

function hash2D(ix, iy, seed = 1337) {
    let n = ix * 374761393 + iy * 668265263 + seed * 1442695041;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function periodicValueNoise2D(u, v, periodX, periodY, seed = 1337) {
    const x = u * periodX;
    const y = v * periodY;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);

    const x0 = ((ix % periodX) + periodX) % periodX;
    const x1 = (x0 + 1) % periodX;
    const y0 = ((iy % periodY) + periodY) % periodY;
    const y1 = (y0 + 1) % periodY;

    const a = hash2D(x0, y0, seed);
    const b = hash2D(x1, y0, seed);
    const c = hash2D(x0, y1, seed);
    const d = hash2D(x1, y1, seed);

    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function periodicFbm2D(u, v, basePeriod = 6, octaves = 4, seed = 1337) {
    let value = 0;
    let amp = 0.5;
    let period = basePeriod;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
        value += amp * periodicValueNoise2D(u, v, period, period, seed + i * 97);
        norm += amp;
        amp *= 0.5;
        period *= 2;
    }
    return value / norm;
}

function clampByte(v) {
    return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

function buildJovianDesertAndArenaTextures(arenaHalfSize) {
    const noiseRes = 512;
    const terrainHeight = new Float32Array(noiseRes * noiseRes);
    const detailNoise = new Float32Array(noiseRes * noiseRes);

    for (let py = 0; py < noiseRes; py++) {
        const v = py / noiseRes;
        for (let px = 0; px < noiseRes; px++) {
            const u = px / noiseRes;

            const warpU = (periodicFbm2D(u, v, 4, 3, 101) - 0.5) * 0.22;
            const warpV = (periodicFbm2D(u, v, 4, 3, 202) - 0.5) * 0.22;

            const dunes = Math.sin(((v + warpV) * 10.0 + warpU * 2.0) * Math.PI * 2) * 0.5 + 0.5;
            const macro = periodicFbm2D(u + warpU, v + warpV, 6, 4, 303);
            const micro = periodicFbm2D(u, v, 24, 3, 404);

            const idx = py * noiseRes + px;
            terrainHeight[idx] = dunes * 0.36 + macro * 0.44 + micro * 0.2;
            detailNoise[idx] = micro;
        }
    }

    const sampleTileableField = (field, u, v) => {
        const x = ((u % 1) + 1) % 1 * noiseRes;
        const y = ((v % 1) + 1) % 1 * noiseRes;
        const ix = Math.floor(x) % noiseRes;
        const iy = Math.floor(y) % noiseRes;
        const ix1 = (ix + 1) % noiseRes;
        const iy1 = (iy + 1) % noiseRes;
        const fx = x - Math.floor(x);
        const fy = y - Math.floor(y);

        const top = field[iy * noiseRes + ix] + (field[iy * noiseRes + ix1] - field[iy * noiseRes + ix]) * fx;
        const bot = field[iy1 * noiseRes + ix] + (field[iy1 * noiseRes + ix1] - field[iy1 * noiseRes + ix]) * fx;
        return top + (bot - top) * fy;
    };

    const size = 1024;

    const desertColorCanvas = document.createElement('canvas');
    desertColorCanvas.width = size;
    desertColorCanvas.height = size;
    const desertColorCtx = desertColorCanvas.getContext('2d');
    const desertColorImg = desertColorCtx.createImageData(size, size);

    const desertBumpCanvas = document.createElement('canvas');
    desertBumpCanvas.width = size;
    desertBumpCanvas.height = size;
    const desertBumpCtx = desertBumpCanvas.getContext('2d');
    const desertBumpImg = desertBumpCtx.createImageData(size, size);

    const desertRoughCanvas = document.createElement('canvas');
    desertRoughCanvas.width = size;
    desertRoughCanvas.height = size;
    const desertRoughCtx = desertRoughCanvas.getContext('2d');
    const desertRoughImg = desertRoughCtx.createImageData(size, size);

    const arenaColorCanvas = document.createElement('canvas');
    arenaColorCanvas.width = size;
    arenaColorCanvas.height = size;
    const arenaColorCtx = arenaColorCanvas.getContext('2d');
    const arenaColorImg = arenaColorCtx.createImageData(size, size);

    const arenaBumpCanvas = document.createElement('canvas');
    arenaBumpCanvas.width = size;
    arenaBumpCanvas.height = size;
    const arenaBumpCtx = arenaBumpCanvas.getContext('2d');
    const arenaBumpImg = arenaBumpCtx.createImageData(size, size);

    const arenaRoughCanvas = document.createElement('canvas');
    arenaRoughCanvas.width = size;
    arenaRoughCanvas.height = size;
    const arenaRoughCtx = arenaRoughCanvas.getContext('2d');
    const arenaRoughImg = arenaRoughCtx.createImageData(size, size);

    const dcData = desertColorImg.data;
    const dbData = desertBumpImg.data;
    const drData = desertRoughImg.data;

    const acData = arenaColorImg.data;
    const abData = arenaBumpImg.data;
    const arData = arenaRoughImg.data;

    const pathHalfWidth = 3.9;
    const pathFeather = 1.25;
    const centerPlazaRadius = 9.0;

    for (let y = 0; y < size; y++) {
        const v = y / size;
        const worldZ = ((y / (size - 1)) * 2 - 1) * arenaHalfSize;

        for (let x = 0; x < size; x++) {
            const u = x / size;
            const worldX = ((x / (size - 1)) * 2 - 1) * arenaHalfSize;

            const h = sampleTileableField(terrainHeight, u, v);
            const micro = sampleTileableField(detailNoise, u, v);
            const grain = hash2D(x & 511, y & 511, 909) * 0.06 - 0.03;

            let baseR, baseG, baseB;
            if (h < 0.45) {
                const t = h / 0.45;
                baseR = lerp(138, 184, t);
                baseG = lerp(76, 112, t);
                baseB = lerp(38, 56, t);
            } else if (h < 0.78) {
                const t = (h - 0.45) / 0.33;
                baseR = lerp(184, 218, t);
                baseG = lerp(112, 148, t);
                baseB = lerp(56, 82, t);
            } else {
                const t = (h - 0.78) / 0.22;
                baseR = lerp(218, 240, t);
                baseG = lerp(148, 178, t);
                baseB = lerp(82, 110, t);
            }

            const sandShift = (micro - 0.5) * 28 + grain * 150;
            baseR += sandShift;
            baseG += sandShift * 0.74;
            baseB += sandShift * 0.48;

            const baseBump = h * 165 + micro * 65 + grain * 110;
            const baseRough = 205 + (1 - micro) * 38;

            const p = (y * size + x) * 4;

            dcData[p] = clampByte(baseR);
            dcData[p + 1] = clampByte(baseG);
            dcData[p + 2] = clampByte(baseB);
            dcData[p + 3] = 255;

            const dbv = clampByte(baseBump);
            dbData[p] = dbv;
            dbData[p + 1] = dbv;
            dbData[p + 2] = dbv;
            dbData[p + 3] = 255;

            const drv = clampByte(baseRough);
            drData[p] = drv;
            drData[p + 1] = drv;
            drData[p + 2] = drv;
            drData[p + 3] = 255;

            let r = baseR;
            let g = baseG;
            let b = baseB;
            let bumpVal = baseBump;
            let roughVal = baseRough;

            const edgeJitter = (micro - 0.5) * 0.9 + (h - 0.5) * 0.55;
            const distVertPath = Math.abs(worldX) + edgeJitter;
            const distHorizPath = Math.abs(worldZ) + edgeJitter;
            const distCenter = Math.hypot(worldX, worldZ) + edgeJitter * 0.8;

            const maskVert = 1 - smoothstep(pathHalfWidth - 0.45, pathHalfWidth + pathFeather, distVertPath);
            const maskHoriz = 1 - smoothstep(pathHalfWidth - 0.45, pathHalfWidth + pathFeather, distHorizPath);
            const maskPlaza = 1 - smoothstep(centerPlazaRadius - 0.6, centerPlazaRadius + 1.1, distCenter);
            const pathMask = Math.max(maskVert, maskHoriz, maskPlaza);

            if (pathMask > 0.001) {
                const shoulderMask = Math.max(
                    1 - smoothstep(pathHalfWidth + 0.1, pathHalfWidth + pathFeather + 0.9, distVertPath),
                    1 - smoothstep(pathHalfWidth + 0.1, pathHalfWidth + pathFeather + 0.9, distHorizPath)
                );

                const rutV = Math.exp(-Math.pow((Math.abs(worldX) - 1.55) / 0.55, 2)) * maskVert;
                const rutH = Math.exp(-Math.pow((Math.abs(worldZ) - 1.55) / 0.55, 2)) * maskHoriz;
                const rut = Math.max(rutV, rutH);

                const stoneVar = (micro - 0.5) * 18 + grain * 85;
                const pathR = 76 + stoneVar - rut * 14;
                const pathG = 45 + stoneVar * 0.72 - rut * 9;
                const pathB = 28 + stoneVar * 0.58 - rut * 6;

                const darkFactor = shoulderMask * 0.22;
                r = lerp(r * (1 - darkFactor), pathR, pathMask);
                g = lerp(g * (1 - darkFactor), pathG, pathMask);
                b = lerp(b * (1 - darkFactor), pathB, pathMask);

                const pathBump = 95 + micro * 50 - rut * 24 + grain * 75;
                bumpVal = lerp(bumpVal, pathBump, pathMask);

                const pathRough = 168 + (1 - micro) * 32 - rut * 16;
                roughVal = lerp(roughVal, pathRough, pathMask);
            }

            acData[p] = clampByte(r);
            acData[p + 1] = clampByte(g);
            acData[p + 2] = clampByte(b);
            acData[p + 3] = 255;

            const abv = clampByte(bumpVal);
            abData[p] = abv;
            abData[p + 1] = abv;
            abData[p + 2] = abv;
            abData[p + 3] = 255;

            const arv = clampByte(roughVal);
            arData[p] = arv;
            arData[p + 1] = arv;
            arData[p + 2] = arv;
            arData[p + 3] = 255;
        }
    }

    desertColorCtx.putImageData(desertColorImg, 0, 0);
    desertBumpCtx.putImageData(desertBumpImg, 0, 0);
    desertRoughCtx.putImageData(desertRoughImg, 0, 0);

    arenaColorCtx.putImageData(arenaColorImg, 0, 0);
    arenaBumpCtx.putImageData(arenaBumpImg, 0, 0);
    arenaRoughCtx.putImageData(arenaRoughImg, 0, 0);

    const setupTex = (canvas, isColor, repeatCount = 1) => {
        const tex = new THREE.CanvasTexture(canvas);
        if (isColor && 'colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace;
        if (repeatCount > 1) {
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(repeatCount, repeatCount);
        }
        tex.anisotropy = isColor ? 8 : 4;
        tex.needsUpdate = true;
        return tex;
    };

    const repeatFactor = 9;

    return {
        desert: {
            map: setupTex(desertColorCanvas, true, repeatFactor),
            bumpMap: setupTex(desertBumpCanvas, false, repeatFactor),
            roughnessMap: setupTex(desertRoughCanvas, false, repeatFactor),
            repeatFactor
        },
        arena: {
            map: setupTex(arenaColorCanvas, true, 1),
            bumpMap: setupTex(arenaBumpCanvas, false, 1),
            roughnessMap: setupTex(arenaRoughCanvas, false, 1)
        }
    };
}

function buildFuturisticPerimeterBarriers(envGroup, arenaHalfSize) {
    const mapSize = arenaHalfSize * 2;
    const dummy = new THREE.Object3D();

    const offsets = [];
    for (let d = 4; d < arenaHalfSize - 0.5; d += 4) {
        offsets.push(-d, d);
    }

    const pylonPositions = [];
    for (const x of offsets) {
        pylonPositions.push({ x, z: -arenaHalfSize, rotY: 0, corner: false });
        pylonPositions.push({ x, z: arenaHalfSize, rotY: 0, corner: false });
    }
    for (const z of offsets) {
        pylonPositions.push({ x: -arenaHalfSize, z, rotY: Math.PI / 2, corner: false });
        pylonPositions.push({ x: arenaHalfSize, z, rotY: Math.PI / 2, corner: false });
    }

    const corners = [
        { x: -arenaHalfSize, z: -arenaHalfSize, rotY: Math.PI * 0.25, corner: true },
        { x: arenaHalfSize, z: -arenaHalfSize, rotY: -Math.PI * 0.25, corner: true },
        { x: arenaHalfSize, z: arenaHalfSize, rotY: Math.PI * 0.25, corner: true },
        { x: -arenaHalfSize, z: arenaHalfSize, rotY: -Math.PI * 0.25, corner: true }
    ];
    pylonPositions.push(...corners);

    const totalPylons = pylonPositions.length;

    const baseMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        metalness: 0.85,
        roughness: 0.3
    });
    const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        metalness: 0.88,
        roughness: 0.22
    });
    const glowCyanMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8
    });

    const baseGeo = new THREE.BoxGeometry(0.46, 0.14, 0.46);
    const baseInstanced = new THREE.InstancedMesh(baseGeo, baseMat, totalPylons);

    const bodyGeo = new THREE.BoxGeometry(0.26, 1.32, 0.26);
    const bodyInstanced = new THREE.InstancedMesh(bodyGeo, bodyMat, totalPylons);
    bodyInstanced.castShadow = true;

    const capGeo = new THREE.BoxGeometry(0.32, 0.11, 0.32);
    const capInstanced = new THREE.InstancedMesh(capGeo, baseMat, totalPylons);

    const ringGeo = new THREE.BoxGeometry(0.3, 0.16, 0.3);
    const ringInstanced = new THREE.InstancedMesh(ringGeo, glowCyanMat, totalPylons);

    const stripGeo = new THREE.BoxGeometry(0.07, 0.68, 0.29);
    const stripInstanced = new THREE.InstancedMesh(stripGeo, glowCyanMat, totalPylons);

    pylonPositions.forEach((p, idx) => {
        const hScale = p.corner ? 1.28 : 1.0;
        const wScale = p.corner ? 1.32 : 1.0;

        dummy.position.set(p.x, 0.07, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(wScale, 1, wScale);
        dummy.updateMatrix();
        baseInstanced.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(p.x, 0.66 * hScale, p.z);
        dummy.scale.set(wScale, hScale, wScale);
        dummy.updateMatrix();
        bodyInstanced.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(p.x, 1.37 * hScale, p.z);
        dummy.scale.set(wScale, 1, wScale);
        dummy.updateMatrix();
        capInstanced.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(p.x, 1.18 * hScale, p.z);
        dummy.scale.set(wScale, 1, wScale);
        dummy.updateMatrix();
        ringInstanced.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(p.x, 0.56 * hScale, p.z);
        dummy.scale.set(1, hScale, wScale);
        dummy.updateMatrix();
        stripInstanced.setMatrixAt(idx, dummy.matrix);
    });

    baseInstanced.instanceMatrix.needsUpdate = true;
    bodyInstanced.instanceMatrix.needsUpdate = true;
    capInstanced.instanceMatrix.needsUpdate = true;
    ringInstanced.instanceMatrix.needsUpdate = true;
    stripInstanced.instanceMatrix.needsUpdate = true;

    envGroup.add(baseInstanced, bodyInstanced, capInstanced, ringInstanced, stripInstanced);

    const lowerRailMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.88,
        roughness: 0.24
    });
    const beamOuterMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.82
    });
    const beamCoreMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe
    });
    const fieldCurtainMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.1,
        side: THREE.DoubleSide,
        depthWrite: false
    });

    const sides = [
        { x: 0, z: -arenaHalfSize, rotY: 0 },
        { x: 0, z: arenaHalfSize, rotY: 0 },
        { x: -arenaHalfSize, z: 0, rotY: Math.PI / 2 },
        { x: arenaHalfSize, z: 0, rotY: Math.PI / 2 }
    ];

    const lowerRailGeo = new THREE.BoxGeometry(mapSize, 0.09, 0.11);
    const beamOuterGeo = new THREE.BoxGeometry(mapSize, 0.11, 0.11);
    const beamCoreGeo = new THREE.BoxGeometry(mapSize, 0.04, 0.04);
    const curtainGeo = new THREE.PlaneGeometry(mapSize, 0.44);

    for (const s of sides) {
        const lowerRail = new THREE.Mesh(lowerRailGeo, lowerRailMat);
        lowerRail.position.set(s.x, 0.48, s.z);
        lowerRail.rotation.y = s.rotY;

        const beamOuter = new THREE.Mesh(beamOuterGeo, beamOuterMat);
        beamOuter.position.set(s.x, 1.0, s.z);
        beamOuter.rotation.y = s.rotY;

        const beamCore = new THREE.Mesh(beamCoreGeo, beamCoreMat);
        beamCore.position.set(s.x, 1.0, s.z);
        beamCore.rotation.y = s.rotY;

        const curtain = new THREE.Mesh(curtainGeo, fieldCurtainMat);
        curtain.position.set(s.x, 0.74, s.z);
        curtain.rotation.y = s.rotY;

        envGroup.add(lowerRail, beamOuter, beamCore, curtain);
    }
}

export function setupJupiterEnvironment(scene, arenaHalfSize) {
    const envGroup = new THREE.Group();
    scene.add(envGroup);

    const hemiLight = new THREE.HemisphereLight(0xffe4bd, 0x7c4422, 0.95);
    envGroup.add(hemiLight);

    const fillLight = new THREE.DirectionalLight(0xffd7a8, 0.48);
    fillLight.position.set(-28, 38, -22);
    envGroup.add(fillLight);

    const mapSize = arenaHalfSize * 2;
    const { desert, arena } = buildJovianDesertAndArenaTextures(arenaHalfSize);

    const outerSpan = mapSize * desert.repeatFactor;
    const outerGeo = new THREE.PlaneGeometry(outerSpan, outerSpan, 1, 1);
    outerGeo.rotateX(-Math.PI / 2);

    const outerMat = new THREE.MeshStandardMaterial({
        map: desert.map,
        bumpMap: desert.bumpMap,
        bumpScale: 0.14,
        roughnessMap: desert.roughnessMap,
        roughness: 1.0,
        metalness: 0.04
    });

    const outerDesertMesh = new THREE.Mesh(outerGeo, outerMat);
    outerDesertMesh.position.y = 0.02;
    outerDesertMesh.receiveShadow = true;
    envGroup.add(outerDesertMesh);

    const arenaGeo = new THREE.PlaneGeometry(mapSize, mapSize, 1, 1);
    arenaGeo.rotateX(-Math.PI / 2);

    const arenaMat = new THREE.MeshStandardMaterial({
        map: arena.map,
        bumpMap: arena.bumpMap,
        bumpScale: 0.14,
        roughnessMap: arena.roughnessMap,
        roughness: 1.0,
        metalness: 0.05
    });

    const arenaMesh = new THREE.Mesh(arenaGeo, arenaMat);
    arenaMesh.position.y = 0.04;
    arenaMesh.receiveShadow = true;
    envGroup.add(arenaMesh);

    buildFuturisticPerimeterBarriers(envGroup, arenaHalfSize);

    // Balises rasantes le long des chemins vertical et horizontal (espacées du sol pour éviter tout clignotement)
    const studGeo = new THREE.BoxGeometry(0.22, 0.02, 0.52);
    const studMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
    });
    const studPositions = [];
    const pathOffset = 3.75;
    for (let d = 12; d <= arenaHalfSize - 2.5; d += 6.5) {
        for (const s of [-1, 1]) {
            const pos = d * s;
            studPositions.push({ x: -pathOffset, z: pos, rotY: 0 });
            studPositions.push({ x: pathOffset, z: pos, rotY: 0 });
            studPositions.push({ x: pos, z: -pathOffset, rotY: Math.PI / 2 });
            studPositions.push({ x: pos, z: pathOffset, rotY: Math.PI / 2 });
        }
    }

    const studsInstanced = new THREE.InstancedMesh(studGeo, studMat, studPositions.length);
    const dummy = new THREE.Object3D();
    studPositions.forEach((sp, idx) => {
        dummy.position.set(sp.x, 0.055, sp.z);
        dummy.rotation.set(0, sp.rotY, 0);
        dummy.updateMatrix();
        studsInstanced.setMatrixAt(idx, dummy.matrix);
    });
    studsInstanced.instanceMatrix.needsUpdate = true;
    envGroup.add(studsInstanced);

    const dustCount = 160;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
        dustPositions[i * 3] = (hash2D(i, 10, 811) * 2 - 1) * (arenaHalfSize * 1.4);
        dustPositions[i * 3 + 1] = 0.6 + hash2D(i, 20, 812) * 7.5;
        dustPositions[i * 3 + 2] = (hash2D(i, 30, 813) * 2 - 1) * (arenaHalfSize * 1.4);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
        color: 0xf59e0b,
        size: 0.18,
        transparent: true,
        opacity: 0.25,
        depthWrite: false
    });
    envGroup.add(new THREE.Points(dustGeo, dustMat));

    return { arenaMat };
}