import * as THREE from 'three';
import { createSeededRandom } from '../../../utils/math.js';

export function createRingSurfaceTexture() {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cx = size / 2;
    const cy = size / 2;
    const maxR = size / 2;

    ctx.clearRect(0, 0, size, size);

    const rand = createSeededRandom(9941);
    const steps = 420;
    for (let i = 0; i < steps; i++) {
        const t = i / steps;
        const r = t * maxR;
        if (t < 0.14) continue;

        const isCassini = t > 0.64 && t < 0.695;
        const isEncke = t > 0.86 && t < 0.875;

        let color;
        let alpha;

        if (isCassini) {
            color = '22, 18, 15';
            alpha = 0.85;
        } else if (isEncke) {
            color = '30, 26, 22';
            alpha = 0.7;
        } else if (t < 0.35) {
            color = '158, 122, 82';
            alpha = 0.45 + rand() * 0.2;
        } else if (t < 0.64) {
            const shade = Math.floor(205 + rand() * 45);
            color = `${shade}, ${Math.floor(shade * 0.84)}, ${Math.floor(shade * 0.58)}`;
            alpha = 0.75 + rand() * 0.22;
        } else {
            const shade = Math.floor(190 + rand() * 40);
            color = `${shade}, ${Math.floor(shade * 0.88)}, ${Math.floor(shade * 0.74)}`;
            alpha = 0.65 + rand() * 0.2;
        }

        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${color}, ${alpha})`;
        ctx.lineWidth = (maxR / steps) * 1.45;
        ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

export function setupSaturnBackdrop(scene) {
    const rand = createSeededRandom(5150);
    const starCount = 2400;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const palette = [0xffffff, 0xfef08a, 0xbae6fd, 0xfde68a, 0xe0f2fe];
    const tmpColor = new THREE.Color();

    for (let i = 0; i < starCount; i++) {
        const theta = rand() * Math.PI * 2;
        const phi = Math.acos(2 * rand() - 1);
        const dist = 160 + rand() * 110;
        positions[i * 3] = dist * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = Math.max(-35, dist * Math.cos(phi) * 0.75 + 15);
        positions[i * 3 + 2] = dist * Math.sin(phi) * Math.sin(theta);

        const brightness = 0.55 + rand() * 0.45;
        tmpColor.setHex(palette[i % palette.length]).multiplyScalar(brightness);
        colors[i * 3] = tmpColor.r;
        colors[i * 3 + 1] = tmpColor.g;
        colors[i * 3 + 2] = tmpColor.b;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starMat = new THREE.PointsMaterial({
        size: 1.25,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        depthWrite: false
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    const nebulaGeo = new THREE.RingGeometry(110, 220, 48);
    const nebulaMat = new THREE.MeshBasicMaterial({
        color: 0x1e293b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.14,
        depthWrite: false
    });
    const nebula = new THREE.Mesh(nebulaGeo, nebulaMat);
    nebula.position.set(0, 45, -160);
    nebula.rotation.set(0.4, 0.2, 0.35);
    scene.add(nebula);

    return stars;
}

export function setupSaturnRingSurface(scene, rotatingRingGroup, ringRadius, fixedCenterRadius = 17.7) {
    const rMax = ringRadius;
    const rCenter = Math.min(fixedCenterRadius, rMax - 1);
    const ringTex = createRingSurfaceTexture();

    const mainDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(rMax, rMax + 0.6, 0.45, 96),
        new THREE.MeshStandardMaterial({
            map: ringTex,
            color: 0xffe8c2,
            roughness: 0.72,
            metalness: 0.12
        })
    );
    mainDisc.position.y = -0.225;
    mainDisc.receiveShadow = true;
    rotatingRingGroup.add(mainDisc);

    const fixedCenterDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(rCenter, rCenter, 0.454, 72),
        new THREE.MeshStandardMaterial({
            map: ringTex,
            color: 0xffe8c2,
            roughness: 0.72,
            metalness: 0.12
        })
    );
    fixedCenterDisc.position.y = -0.223;
    fixedCenterDisc.receiveShadow = true;
    scene.add(fixedCenterDisc);

    const grooveSpecs = [
        { rIn: rMax * 0.64, rOut: rMax * 0.69, color: 0x090d16, opacity: 0.78 },
        { rIn: rMax * 0.965, rOut: rMax * 0.995, color: 0xfde68a, opacity: 0.35 }
    ];

    for (const g of grooveSpecs) {
        if (g.rOut <= rCenter) continue;
        const band = new THREE.Mesh(
            new THREE.RingGeometry(Math.max(g.rIn, rCenter), g.rOut, 96),
            new THREE.MeshBasicMaterial({
                color: g.color,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: g.opacity,
                depthWrite: false
            })
        );
        band.rotation.x = -Math.PI / 2;
        band.position.y = 0.012;
        rotatingRingGroup.add(band);
    }
}

export function setupSaturnIceChunks(rotatingRingGroup, ringRadius) {
    const chunkCount = 190;
    const geo = new THREE.IcosahedronGeometry(0.45, 0);
    const mat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.55,
        metalness: 0.15
    });

    const instancedChunks = new THREE.InstancedMesh(geo, mat, chunkCount);
    const rand = createSeededRandom(7331);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const tintPalette = [0xfef3c7, 0xe0f2fe, 0xd6d3d1, 0xfde68a];

    for (let i = 0; i < chunkCount; i++) {
        const angle = rand() * Math.PI * 2;
        const radius = ringRadius + 1.2 + rand() * 9.5;
        const y = (rand() - 0.5) * 3.8;

        dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);

        const scale = 0.35 + rand() * 1.15;
        dummy.scale.set(scale, scale * (0.6 + rand() * 0.5), scale);
        dummy.updateMatrix();
        instancedChunks.setMatrixAt(i, dummy.matrix);

        color.setHex(tintPalette[i % tintPalette.length]);
        instancedChunks.setColorAt(i, color);
    }

    instancedChunks.instanceMatrix.needsUpdate = true;
    if (instancedChunks.instanceColor) {
        instancedChunks.instanceColor.needsUpdate = true;
    }
    rotatingRingGroup.add(instancedChunks);
}