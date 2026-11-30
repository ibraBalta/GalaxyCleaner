import * as THREE from 'three';

function hash2D(x, y, seed) {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
}

function valueNoise2D(x, y, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);

    const a = hash2D(ix, iy, seed);
    const b = hash2D(ix + 1, iy, seed);
    const c = hash2D(ix, iy + 1, seed);
    const d = hash2D(ix + 1, iy + 1, seed);

    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbmSpherical(nx, ny, nz, seed, octaves = 5) {
    let val = 0;
    let amp = 0.5;
    let freq = 2.2;
    for (let i = 0; i < octaves; i++) {
        const n1 = valueNoise2D(nx * freq + 11.3, ny * freq + 5.7, seed + i * 19);
        const n2 = valueNoise2D(nz * freq + 23.1, ny * freq - 8.4, seed + i * 31);
        val += ((n1 + n2) * 0.5) * amp;
        freq *= 2.05;
        amp *= 0.5;
    }
    return val;
}

function generatePlanetTextures(type, width = 512, height = 256) {
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = width;
    colorCanvas.height = height;
    const cCtx = colorCanvas.getContext('2d');
    const cImg = cCtx.createImageData(width, height);

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = width;
    bumpCanvas.height = height;
    const bCtx = bumpCanvas.getContext('2d');
    const bImg = bCtx.createImageData(width, height);

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = width;
    roughCanvas.height = height;
    const rCtx = roughCanvas.getContext('2d');
    const rImg = rCtx.createImageData(width, height);

    const seed = type === 'earth' ? 101 : type === 'mars' ? 202 : 303;

    for (let y = 0; y < height; y++) {
        const v = y / (height - 1);
        const theta = v * Math.PI;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);
        const lat = Math.abs(cosT);

        for (let x = 0; x < width; x++) {
            const u = x / width;
            const phi = u * Math.PI * 2;
            const nx = sinT * Math.cos(phi);
            const ny = cosT;
            const nz = sinT * Math.sin(phi);

            const idx = (y * width + x) * 4;
            let r = 0, g = 0, b = 0, bump = 128, rough = 180;

            if (type === 'earth') {
                const n = fbmSpherical(nx, ny, nz, seed, 5);
                const detail = fbmSpherical(nx * 2.5, ny * 2.5, nz * 2.5, seed + 50, 3);
                const iceThreshold = 0.86 - n * 0.08;

                if (lat > iceThreshold) {
                    r = 240; g = 248; b = 255;
                    bump = 160;
                    rough = 110;
                } else if (n < 0.49) {
                    const depth = Math.max(0, Math.min(1, (0.49 - n) / 0.25));
                    r = Math.round(14 + (1 - depth) * 28);
                    g = Math.round(68 + (1 - depth) * 85);
                    b = Math.round(145 + (1 - depth) * 75);
                    bump = 95;
                    rough = 42;
                } else {
                    const elev = Math.min(1, (n - 0.49) / 0.36);
                    if (elev < 0.08) {
                        r = 212; g = 196; b = 148;
                        bump = 135;
                        rough = 195;
                    } else if (elev < 0.55) {
                        const forest = detail;
                        r = Math.round(34 + forest * 48);
                        g = Math.round(115 + forest * 55);
                        b = Math.round(46 + forest * 24);
                        bump = Math.round(145 + elev * 50);
                        rough = 210;
                    } else if (elev < 0.8) {
                        r = Math.round(115 + elev * 35);
                        g = Math.round(108 + elev * 30);
                        b = Math.round(98 + elev * 28);
                        bump = Math.round(185 + elev * 50);
                        rough = 225;
                    } else {
                        r = 244; g = 246; b = 250;
                        bump = 245;
                        rough = 140;
                    }
                }
            } else if (type === 'mars') {
                const n = fbmSpherical(nx, ny, nz, seed, 5);
                const ridge = Math.abs(fbmSpherical(nx * 1.8, ny * 1.8, nz * 1.8, seed + 77, 4) - 0.5) * 2;
                const crater = fbmSpherical(nx * 4.5, ny * 4.5, nz * 4.5, seed + 99, 2);

                if (lat > 0.9 - n * 0.05) {
                    r = 242; g = 232; b = 224;
                    bump = 175;
                    rough = 145;
                } else {
                    const tone = n * 0.7 + ridge * 0.3;
                    r = Math.round(135 + tone * 95);
                    g = Math.round(48 + tone * 58);
                    b = Math.round(24 + tone * 32);

                    if (crater > 0.68) {
                        r = Math.round(r * 0.74);
                        g = Math.round(g * 0.72);
                        b = Math.round(b * 0.72);
                        bump = 90;
                    } else {
                        bump = Math.round(115 + tone * 125);
                    }
                    rough = 230;
                }
            } else {
                const turb = fbmSpherical(nx * 1.2, ny * 4.5, nz * 1.2, seed, 4) * 0.09;
                const bandCoord = (v + turb) * 18;
                const band = Math.sin(bandCoord * Math.PI) * 0.5 + 0.5;
                const fine = Math.sin(bandCoord * Math.PI * 3.2) * 0.5 + 0.5;
                const swirl = fbmSpherical(nx * 3.5, ny * 6.0, nz * 3.5, seed + 33, 3);

                const mix = band * 0.6 + fine * 0.2 + swirl * 0.2;
                r = Math.round(196 + mix * 52);
                g = Math.round(164 + mix * 54);
                b = Math.round(108 + mix * 48);
                bump = Math.round(122 + band * 18);
                rough = 155;
            }

            cImg.data[idx] = r;
            cImg.data[idx + 1] = g;
            cImg.data[idx + 2] = b;
            cImg.data[idx + 3] = 255;

            bImg.data[idx] = bump;
            bImg.data[idx + 1] = bump;
            bImg.data[idx + 2] = bump;
            bImg.data[idx + 3] = 255;

            rImg.data[idx] = rough;
            rImg.data[idx + 1] = rough;
            rImg.data[idx + 2] = rough;
            rImg.data[idx + 3] = 255;
        }
    }

    cCtx.putImageData(cImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    const map = new THREE.CanvasTexture(colorCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;

    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;

    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    roughnessMap.wrapS = THREE.RepeatWrapping;

    return { map, bumpMap, roughnessMap };
}

function generateCloudTexture(seed = 555, width = 512, height = 256) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(width, height);

    for (let y = 0; y < height; y++) {
        const theta = (y / (height - 1)) * Math.PI;
        const sinT = Math.sin(theta);
        const cosT = Math.cos(theta);

        for (let x = 0; x < width; x++) {
            const phi = (x / width) * Math.PI * 2;
            const nx = sinT * Math.cos(phi);
            const ny = cosT;
            const nz = sinT * Math.sin(phi);

            const n = fbmSpherical(nx * 1.4, ny * 2.2, nz * 1.4, seed, 5);
            const alpha = Math.max(0, Math.min(255, Math.round((n - 0.5) * 760)));
            const idx = (y * width + x) * 4;
            img.data[idx] = 255;
            img.data[idx + 1] = 255;
            img.data[idx + 2] = 255;
            img.data[idx + 3] = alpha;
        }
    }

    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    return tex;
}

function generateSaturnRingTexture(width = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(width, 16);

    for (let x = 0; x < width; x++) {
        const t = x / (width - 1);
        let alpha = 0;
        let r = 235, g = 205, b = 148;

        if (t < 0.14) {
            alpha = t * 1.4;
            r = 160; g = 140; b = 115;
        } else if (t < 0.56) {
            const wave = Math.sin(t * 95) * 0.14 + Math.cos(t * 210) * 0.08;
            alpha = 0.88 + wave;
            r = 245; g = 216; b = 158;
        } else if (t < 0.63) {
            alpha = 0.06;
        } else if (t < 0.94) {
            const wave = Math.sin(t * 130) * 0.12;
            alpha = 0.68 + wave;
            r = 224; g = 194; b = 142;
        } else {
            alpha = (1 - t) * 4.5;
        }

        const aByte = Math.max(0, Math.min(255, Math.round(alpha * 255)));
        for (let y = 0; y < 16; y++) {
            const idx = (y * width + x) * 4;
            img.data[idx] = r;
            img.data[idx + 1] = g;
            img.data[idx + 2] = b;
            img.data[idx + 3] = aByte;
        }
    }

    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createAtmosphereMesh(radius, hexColor, intensity = 0.75) {
    const geo = new THREE.SphereGeometry(radius, 48, 36);
    const mat = new THREE.ShaderMaterial({
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
            uColor: { value: new THREE.Color(hexColor) },
            uIntensity: { value: intensity }
        },
        vertexShader: `
            varying vec3 vNormal;
            varying vec3 vViewPosition;
            void main() {
                vNormal = normalize(normalMatrix * normal);
                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                vViewPosition = -mvPosition.xyz;
                gl_Position = projectionMatrix * mvPosition;
            }
        `,
        fragmentShader: `
            uniform vec3 uColor;
            uniform float uIntensity;
            varying vec3 vNormal;
            varying vec3 vViewPosition;
            void main() {
                vec3 viewDir = normalize(vViewPosition);
                float fresnel = pow(clamp(1.0 + dot(viewDir, vNormal), 0.0, 1.0), 3.2);
                gl_FragColor = vec4(uColor, fresnel * uIntensity);
            }
        `
    });
    return new THREE.Mesh(geo, mat);
}

function createRingUVGeometry(innerRadius, outerRadius, segments = 72) {
    const geo = new THREE.RingGeometry(innerRadius, outerRadius, segments, 1);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const r = Math.hypot(x, y);
        const u = (r - innerRadius) / (outerRadius - innerRadius);
        uv.setXY(i, u, 0.5);
    }
    return geo;
}

export function createRealisticPlanetPortal(cfg) {
    const group = new THREE.Group();

    const baseAccent = cfg.id === 'earth' ? 0x34d399 : cfg.id === 'mars' ? 0xf97316 : 0xfacc15;
    const radius = cfg.id === 'saturn' ? 1.18 : 1.46;

    // Socle technologique de téléportation
    const basePlinth = new THREE.Mesh(
        new THREE.CylinderGeometry(2.55, 2.85, 0.14, 48),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.85, roughness: 0.25 })
    );
    basePlinth.position.y = 0.07;
    group.add(basePlinth);

    const innerWell = new THREE.Mesh(
        new THREE.CircleGeometry(2.25, 48),
        new THREE.MeshBasicMaterial({
            color: baseAccent,
            transparent: true,
            opacity: cfg.locked ? 0.08 : 0.2,
            side: THREE.DoubleSide
        })
    );
    innerWell.rotation.x = -Math.PI / 2;
    innerWell.position.y = 0.15;
    group.add(innerWell);

    const pad = new THREE.Mesh(
        new THREE.RingGeometry(2.28, 2.72, 48),
        new THREE.MeshBasicMaterial({
            color: cfg.locked ? 0x64748b : baseAccent,
            side: THREE.DoubleSide
        })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.16;
    group.add(pad);

    const holoOrbitRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.42, 0.035, 12, 64),
        new THREE.MeshBasicMaterial({
            color: baseAccent,
            transparent: true,
            opacity: cfg.locked ? 0.22 : 0.72
        })
    );
    holoOrbitRing.rotation.x = Math.PI / 2;
    holoOrbitRing.position.y = 0.55;
    group.add(holoOrbitRing);

    const beamGeo = new THREE.CylinderGeometry(1.75, 2.25, 3.6, 36, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
        color: baseAccent,
        transparent: true,
        opacity: cfg.locked ? 0.02 : 0.09,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending
    });
    const portalBeam = new THREE.Mesh(beamGeo, beamMat);
    portalBeam.position.y = 1.9;
    group.add(portalBeam);

    // Sphère planétaire haute résolution + textures procédurales
    const textures = generatePlanetTextures(cfg.id);
    const planetMat = new THREE.MeshStandardMaterial({
        map: textures.map,
        bumpMap: textures.bumpMap,
        bumpScale: cfg.id === 'mars' ? 0.055 : cfg.id === 'earth' ? 0.04 : 0.012,
        roughnessMap: textures.roughnessMap,
        roughness: 0.9,
        metalness: 0.05,
        color: cfg.locked ? 0x64748b : 0xffffff
    });

    const planet = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 48), planetMat);
    planet.position.y = 2.55;
    planet.rotation.z = cfg.id === 'earth' ? 0.41 : cfg.id === 'mars' ? 0.44 : 0.47;
    group.add(planet);

    // Couche de nuages animée (Terre et Mars)
    let clouds = null;
    if (cfg.id === 'earth' || cfg.id === 'mars') {
        const cloudTex = generateCloudTexture(cfg.id === 'earth' ? 501 : 602);
        clouds = new THREE.Mesh(
            new THREE.SphereGeometry(radius * 1.022, 48, 36),
            new THREE.MeshStandardMaterial({
                map: cloudTex,
                transparent: true,
                opacity: cfg.id === 'earth' ? (cfg.locked ? 0.25 : 0.78) : (cfg.locked ? 0.1 : 0.26),
                depthWrite: false,
                roughness: 0.95,
                color: cfg.id === 'earth' ? 0xffffff : 0xfed7aa
            })
        );
        planet.add(clouds);
    }

    // Halo atmosphérique Fresnel
    const atmoColor = cfg.id === 'earth' ? 0x38bdf8 : cfg.id === 'mars' ? 0xfb923c : 0xfde047;
    const atmosphere = createAtmosphereMesh(radius * 1.16, atmoColor, cfg.locked ? 0.18 : 0.72);
    planet.add(atmosphere);

    // Anneaux texturés pour Saturne
    let saturnRing = null;
    if (cfg.hasRing) {
        const ringTex = generateSaturnRingTexture();
        const ringGeo = createRingUVGeometry(1.48, 2.55, 80);
        saturnRing = new THREE.Mesh(
            ringGeo,
            new THREE.MeshStandardMaterial({
                map: ringTex,
                transparent: true,
                opacity: cfg.locked ? 0.35 : 0.95,
                side: THREE.DoubleSide,
                roughness: 0.65,
                metalness: 0.05,
                color: cfg.locked ? 0x78716c : 0xffffff
            })
        );
        saturnRing.rotation.x = Math.PI * 0.46;
        saturnRing.rotation.y = 0.12;
        planet.add(saturnRing);
    }

    const setUnlockedState = (unlocked) => {
        pad.material.color.setHex(unlocked ? baseAccent : 0x64748b);
        innerWell.material.opacity = unlocked ? 0.22 : 0.07;
        holoOrbitRing.material.opacity = unlocked ? 0.75 : 0.2;
        portalBeam.material.opacity = unlocked ? 0.095 : 0.015;
        planet.material.color.setHex(unlocked ? 0xffffff : 0x52525b);
        atmosphere.material.uniforms.uIntensity.value = unlocked ? 0.75 : 0.16;

        if (clouds) {
            clouds.material.opacity = cfg.id === 'earth'
                ? (unlocked ? 0.78 : 0.25)
                : (unlocked ? 0.26 : 0.08);
        }
        if (saturnRing) {
            saturnRing.material.color.setHex(unlocked ? 0xffffff : 0x64748b);
            saturnRing.material.opacity = unlocked ? 0.95 : 0.32;
        }
    };

    return {
        group,
        pad,
        planet,
        clouds,
        atmosphere,
        saturnRing,
        holoOrbitRing,
        portalBeam,
        setUnlockedState
    };
}