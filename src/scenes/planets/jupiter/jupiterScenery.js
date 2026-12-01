import * as THREE from 'three';
import { createSeededRandom } from '../../../utils/math.js';

export function createJupiterGroundTexture() {
    const size = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const bands = [
        { stop: 0.0, color: '#8c5332' },
        { stop: 0.12, color: '#d9b38c' },
        { stop: 0.24, color: '#b86b35' },
        { stop: 0.36, color: '#ebd2b7' },
        { stop: 0.48, color: '#a84b28' },
        { stop: 0.60, color: '#e3c4a3' },
        { stop: 0.72, color: '#c4713b' },
        { stop: 0.85, color: '#dfc09f' },
        { stop: 1.0, color: '#8c5332' }
    ];

    const grad = ctx.createLinearGradient(0, 0, 0, size);
    for (const b of bands) {
        grad.addColorStop(b.stop, b.color);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const rand = createSeededRandom(4402);
    for (let i = 0; i < 160; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const rx = 25 + rand() * 90;
        const ry = 4 + rand() * 14;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 238, 215, 0.14)' : 'rgba(130, 52, 24, 0.14)';
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // Grande Tache Rouge stylisée dans un coin de la surface
    ctx.save();
    ctx.translate(size * 0.72, size * 0.68);
    const spotGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, 95);
    spotGrad.addColorStop(0, 'rgba(185, 56, 28, 0.65)');
    spotGrad.addColorStop(0.6, 'rgba(210, 88, 45, 0.4)');
    spotGrad.addColorStop(1, 'rgba(210, 88, 45, 0)');
    ctx.fillStyle = spotGrad;
    ctx.scale(1.5, 0.9);
    ctx.beginPath();
    ctx.arc(0, 0, 95, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
}

export function setupJupiterEnvironment(scene, arenaHalfSize) {
    const len = arenaHalfSize * 2;
    const groundTex = createJupiterGroundTexture();

    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(len, len),
        new THREE.MeshStandardMaterial({
            map: groundTex,
            roughness: 0.85,
            metalness: 0.08
        })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Bordure énergétique lumineuse autour de la plateforme géante
    const borderGroup = new THREE.Group();
    const borderMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.3 });
    const hBar = new THREE.BoxGeometry(len, 0.35, 0.35);
    const vBar = new THREE.BoxGeometry(0.35, 0.35, len);

    for (const [geo, x, z] of [
        [hBar, 0, -arenaHalfSize],
        [hBar, 0, arenaHalfSize],
        [vBar, -arenaHalfSize, 0],
        [vBar, arenaHalfSize, 0]
    ]) {
        const bar = new THREE.Mesh(geo, borderMat);
        bar.position.set(x, 0.35, z);
        borderGroup.add(bar);
    }

    const pylonGeo = new THREE.CylinderGeometry(0.55, 0.75, 3.6, 8);
    const step = 16;
    for (let i = -arenaHalfSize; i <= arenaHalfSize; i += step) {
        for (const [px, pz] of [
            [i, -arenaHalfSize],
            [i, arenaHalfSize],
            [-arenaHalfSize, i],
            [arenaHalfSize, i]
        ]) {
            const pylon = new THREE.Mesh(pylonGeo, postMat);
            pylon.position.set(px, 1.8, pz);
            borderGroup.add(pylon);
        }
    }
    scene.add(borderGroup);

    // Lunes galiléennes (Io, Europe, Ganymède) en arrière-plan
    const moons = new THREE.Group();
    const moonSpecs = [
        { r: 14, color: 0xfde047, pos: [-160, 75, -220] },
        { r: 10, color: 0xe0f2fe, pos: [190, 90, -240] },
        { r: 22, color: 0xcbd5e1, pos: [40, 120, -280] }
    ];
    for (const m of moonSpecs) {
        const mesh = new THREE.Mesh(
            new THREE.SphereGeometry(m.r, 24, 18),
            new THREE.MeshStandardMaterial({ color: m.color, roughness: 0.85 })
        );
        mesh.position.set(...m.pos);
        moons.add(mesh);
    }
    scene.add(moons);

    return moons;
}