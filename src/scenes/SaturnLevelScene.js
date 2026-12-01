import * as THREE from 'three';
import { PlanetLevelScene } from './PlanetLevelScene.js';
import { createSeededRandom } from './planetHelpers.js';

export class SaturnLevelScene extends PlanetLevelScene {
    constructor(vehicle, onHUDChange, itemConfig = {}) {
        const userOnWorldCleared = itemConfig.onWorldCleared;
        const ringRadius = itemConfig.ringRadius ?? 46;
        const centerPos = new THREE.Vector3(0, 0, 0);

        super(vehicle, onHUDChange, {
            ...itemConfig,
            count: itemConfig.count ?? 20000,
            arenaHalfSize: ringRadius,
            basePos: centerPos,
            baseRadius: itemConfig.baseRadius ?? 7.2,
            safeShipMargin: itemConfig.safeShipMargin ?? 10.5,
            saveKey: 'gc_world_saturn_ring_v1',
            skyColor: 0x03050c,
            fogNear: 90,
            fogFar: 290,
            groundColor: 0xc99654,
            groundRoughness: 0.72,
            fenceStyle: 'none',
            padRingColor: 0x38bdf8,
            shipAccentColor: 0x38bdf8,
            geometry: itemConfig.geometry || new THREE.SphereGeometry(0.32, 14, 10),
            pileCount: itemConfig.pileCount ?? 48,
            onWorldCleared: () => {
                this.activateRingHarmony(true);
                userOnWorldCleared?.();
            }
        });

        this.ringRadius = ringRadius;
        this.ringSpinSpeed = 0.075;
        this.saturnTime = 0;
        this.harmonyActive = false;
        this.harmonyProgress = 0;
        this.celebrationParticles = [];
        this.rotatingRingGroup = new THREE.Group();
        this.scene.add(this.rotatingRingGroup);

        this.setupUniverseBackdrop();
        this.setupRotatingRingSurface();
        this.setupAmbientIceChunks();
        this.redistributeItemsOnRing();

        if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.activateRingHarmony(false);
        }
    }

    createRingSurfaceTexture() {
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

    setupUniverseBackdrop() {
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
        this.stars = new THREE.Points(starGeo, starMat);
        this.scene.add(this.stars);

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
        this.scene.add(nebula);
    }

    setupRotatingRingSurface() {
        const rMax = this.ringRadius;
        const ringTex = this.createRingSurfaceTexture();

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
        this.rotatingRingGroup.add(mainDisc);

        const grooveSpecs = [
            { rIn: rMax * 0.64, rOut: rMax * 0.69, color: 0x090d16, opacity: 0.78 },
            { rIn: rMax * 0.965, rOut: rMax * 0.995, color: 0xfde68a, opacity: 0.35 }
        ];

        for (const g of grooveSpecs) {
            const band = new THREE.Mesh(
                new THREE.RingGeometry(g.rIn, g.rOut, 96),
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
            this.rotatingRingGroup.add(band);
        }
    }

    setupAmbientIceChunks() {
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
            const radius = this.ringRadius + 1.2 + rand() * 9.5;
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
        this.rotatingRingGroup.add(instancedChunks);
    }

    redistributeItemsOnRing() {
        const hasSave = Boolean(this.loadSavedBitsOnly());
        if (hasSave) return;

        const maxR = this.ringRadius - 1.6;
        const minR = this.safeShipDistance + 0.5;
        const count = this.itemConfig.count;

        for (let i = 0; i < count; i++) {
            const angle = i * 2.399963229728653;
            const radius = minR + Math.sqrt((i + 0.5) / count) * (maxR - minR);
            const x = Math.cos(angle) * radius;
            const z = Math.sin(angle) * radius;

            this.posX[i] = x;
            this.posZ[i] = z;
            this.posY[i] = this.radiusArr[i] + 0.1 + ((i * 7) % 14) / 10;
            this.velX[i] = this.velY[i] = this.velZ[i] = 0;
            this.syncInstanceMatrix(i);
        }
        this.instancedItems.instanceMatrix.needsUpdate = true;
    }

    loadSavedBitsOnly() {
        try {
            const raw = window.CrazyGames?.SDK?.data?.getItem?.(this.saveKey);
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    }

    activateRingHarmony(animate = true) {
        this.harmonyActive = true;
        if (animate) {
            this.harmonyProgress = 0.01;
            const colors = [0xfacc15, 0x38bdf8, 0xfde047, 0xffffff];
            const geo = new THREE.OctahedronGeometry(0.28, 0);
            for (let i = 0; i < 90; i++) {
                const mat = new THREE.MeshBasicMaterial({
                    color: colors[i % colors.length],
                    transparent: true,
                    opacity: 1
                });
                const mesh = new THREE.Mesh(geo, mat);
                const angle = Math.random() * Math.PI * 2;
                const radius = this.baseRadius + Math.random() * (this.ringRadius - this.baseRadius - 2);
                mesh.position.set(Math.cos(angle) * radius, 0.6 + Math.random() * 1.5, Math.sin(angle) * radius);
                this.scene.add(mesh);

                this.celebrationParticles.push({
                    mesh,
                    vx: (Math.random() - 0.5) * 9,
                    vy: 8 + Math.random() * 10,
                    vz: (Math.random() - 0.5) * 9,
                    rotSpeed: 5 + Math.random() * 6,
                    life: 0,
                    maxLife: 2.0 + Math.random() * 0.9
                });
            }
        } else {
            this.harmonyProgress = 1;
        }
    }

    spawnItems(forceFresh = false) {
        super.spawnItems(forceFresh);
        if (forceFresh) {
            this.redistributeItemsOnRing();
            this.harmonyActive = false;
            this.harmonyProgress = 0;
        } else if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.activateRingHarmony?.(false);
        }
    }

    onPlanetUpdate(frameDt, playerState) {
        this.saturnTime += frameDt;
        const spinDelta = this.ringSpinSpeed * frameDt;

        this.rotatingRingGroup.rotation.y += spinDelta;
        if (this.stars) {
            this.stars.rotation.y += spinDelta * 0.1;
        }

        const maxPlayerR = this.ringRadius - 1.8;
        const distFromCenter = Math.hypot(playerState.pos.x, playerState.pos.z);
        if (distFromCenter > maxPlayerR && distFromCenter > 0.0001) {
            const nx = playerState.pos.x / distFromCenter;
            const nz = playerState.pos.z / distFromCenter;
            playerState.pos.x = nx * maxPlayerR;
            playerState.pos.z = nz * maxPlayerR;
            const vn = playerState.vel.x * nx + playerState.vel.z * nz;
            if (vn > 0) {
                playerState.vel.x -= vn * nx;
                playerState.vel.z -= vn * nz;
            }
        }

        const cosS = Math.cos(spinDelta);
        const sinS = Math.sin(spinDelta);
        for (let i = 0; i < this.itemConfig.count; i++) {
            if (!this.active[i]) continue;
            const x = this.posX[i];
            const z = this.posZ[i];
            this.posX[i] = x * cosS - z * sinS;
            this.posZ[i] = x * sinS + z * cosS;
        }

        if (this.harmonyActive && this.harmonyProgress < 1) {
            this.harmonyProgress = Math.min(1, this.harmonyProgress + frameDt * 0.6);
        }

        for (let i = this.celebrationParticles.length - 1; i >= 0; i--) {
            const p = this.celebrationParticles[i];
            p.life += frameDt;
            p.vy -= 12 * frameDt;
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
    }

    onStepItemPhysics(i, dt, x, y, z, vx, vy, vz, r) {
        const maxItemR = this.ringRadius - r - 0.5;
        const rSq = x * x + z * z;
        if (rSq > maxItemR * maxItemR && rSq > 0.0001) {
            const d = Math.sqrt(rSq);
            const nx = x / d;
            const nz = z / d;
            x = nx * maxItemR;
            z = nz * maxItemR;
            const vn = vx * nx + vz * nz;
            if (vn > 0) {
                vx -= 1.35 * vn * nx;
                vz -= 1.35 * vn * nz;
            }
        }
        return { x, y, z, vx, vy, vz };
    }
}