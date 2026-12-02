import * as THREE from 'three';

const RACER_CONFIGS = [
    { body: 0xef4444, accent: 0xfef08a, skin: 0x4ade80, antenna: 0x38bdf8 }, // Rouge / Or
    { body: 0x0ea5e9, accent: 0xf8fafc, skin: 0x2dd4bf, antenna: 0xfacc15 }, // Cyan / Blanc
    { body: 0xf59e0b, accent: 0x1e293b, skin: 0xa3e635, antenna: 0xf43f5e }, // Ambre / Carbone
    { body: 0x8b5cf6, accent: 0x38bdf8, skin: 0x4ade80, antenna: 0xfde047 }, // Violet / Néon
    { body: 0x10b981, accent: 0xfbbf24, skin: 0x38bdf8, antenna: 0xfb7185 }, // Émeraude / Ambre
    { body: 0xf43f5e, accent: 0x38bdf8, skin: 0xa3e635, antenna: 0x38bdf8 }  // Rose / Cyan
];

export class SaturnMartianRace {
    constructor(scene, rotatingRingGroup, ringRadius, safeShipDistance) {
        this.scene = scene;
        this.rotatingRingGroup = rotatingRingGroup;
        this.ringRadius = ringRadius;
        this.safeShipDistance = safeShipDistance;

        this.innerTrackR = Math.max(safeShipDistance + 3.8, ringRadius * 0.38);
        this.outerTrackR = ringRadius - 4.2;
        this.trackWidth = Math.max(8, this.outerTrackR - this.innerTrackR);

        this.active = false;
        this.spawnProgress = 0;
        this.raceTime = 0;
        this.racers = [];
        this.grandstands = [];
        this.startLights = [];

        // Groupe mobile sur l'anneau (les bolides)
        this.raceGroup = new THREE.Group();
        this.raceGroup.visible = false;
        this.rotatingRingGroup.add(this.raceGroup);

        // Groupe fixe dans l'espace (barrière de départ + tribunes volantes)
        this.fixedGroup = new THREE.Group();
        this.fixedGroup.visible = false;
        this.scene.add(this.fixedGroup);

        this.setupFixedStartGate();
        this.setupFloatingGrandstands();
        this.setupRacers();
    }

    setupFixedStartGate() {
        const rIn = this.innerTrackR - 1.2;
        const rOut = this.outerTrackR + 1.2;
        const rMid = (rIn + rOut) * 0.5;
        const stripWidth = rOut - rIn;

        // Arche / barrière de départ fixe à l'est (+X), au-dessus de l'anneau qui tourne
        const archGroup = new THREE.Group();
        archGroup.position.set(rMid, 0.08, 0);

        const pylonMat = new THREE.MeshStandardMaterial({
            color: 0x0f172a,
            metalness: 0.85,
            roughness: 0.25
        });
        const trimMat = new THREE.MeshStandardMaterial({
            color: 0x334155,
            metalness: 0.8,
            roughness: 0.3
        });
        const neonMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        const bannerMat = new THREE.MeshBasicMaterial({
            color: 0xfacc15,
            transparent: true,
            opacity: 0.88,
            side: THREE.DoubleSide
        });

        const halfSpan = stripWidth * 0.5 + 0.45;
        const archHeight = 4.8;

        for (const side of [-1, 1]) {
            // Socle hover légèrement décollé de l'anneau en rotation
            const hoverPad = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 0.75), trimMat);
            hoverPad.position.set(side * halfSpan, 0.08, 0);
            archGroup.add(hoverPad);

            const padGlow = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.62), neonMat);
            padGlow.position.set(side * halfSpan, 0.01, 0);
            archGroup.add(padGlow);

            const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, archHeight, 0.36), pylonMat);
            post.position.set(side * halfSpan, archHeight * 0.5, 0);
            archGroup.add(post);

            const strip = new THREE.Mesh(new THREE.BoxGeometry(0.09, archHeight * 0.84, 0.4), neonMat);
            strip.position.set(side * halfSpan, archHeight * 0.5, 0);
            archGroup.add(strip);
        }

        // Portique supérieur
        const topBeam = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 0.6, 0.42, 0.42), pylonMat);
        topBeam.position.set(0, archHeight, 0);
        archGroup.add(topBeam);

        const topNeon = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2, 0.12, 0.45), neonMat);
        topNeon.position.set(0, archHeight - 0.2, 0);
        archGroup.add(topNeon);

        const banner = new THREE.Mesh(new THREE.PlaneGeometry(halfSpan * 1.75, 0.46), bannerMat);
        banner.position.set(0, archHeight - 0.52, 0);
        archGroup.add(banner);

        // Feux de départ verts intégrés au portique
        const lightCount = 5;
        const lightSpacing = 1.15;
        for (let i = 0; i < lightCount; i++) {
            const lx = (i - (lightCount - 1) * 0.5) * lightSpacing;
            const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.48), trimMat);
            housing.position.set(lx, archHeight + 0.32, 0);
            archGroup.add(housing);

            const bulbMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
            const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), bulbMat);
            bulb.position.set(lx, archHeight + 0.32, 0);
            bulb.scale.set(1, 1, 2.35);
            archGroup.add(bulb);
            this.startLights.push({ mesh: bulb, mat: bulbMat, index: i });
        }

        this.fixedGroup.add(archGroup);
    }

    setupFloatingGrandstands() {
        const standAngles = [0.58, 1.84, 3.14, 4.42, 5.66];
        const standRadius = this.ringRadius + 5.8;
        const baseY = 2.35;

        const hullMat = new THREE.MeshStandardMaterial({
            color: 0x0f172a,
            metalness: 0.82,
            roughness: 0.28
        });
        const deckMat = new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            metalness: 0.65,
            roughness: 0.42
        });
        const stepMat = new THREE.MeshStandardMaterial({
            color: 0x334155,
            metalness: 0.55,
            roughness: 0.45
        });
        const neonCyanMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        const neonAmberMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
        const glassRailMat = new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.24,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        const thrusterFlameMat = new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.78
        });

        const skinPalette = [0x4ade80, 0x2dd4bf, 0xa3e635, 0x38bdf8, 0xfacc15];
        const shirtPalette = [0xef4444, 0x0ea5e9, 0xf59e0b, 0x8b5cf6, 0x10b981, 0xf43f5e];
        const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const eyePupil = new THREE.MeshBasicMaterial({ color: 0x0f172a });

        standAngles.forEach((ang, sIdx) => {
            const standRoot = new THREE.Group();
            const sx = Math.cos(ang) * standRadius;
            const sz = Math.sin(ang) * standRadius;
            standRoot.position.set(sx, baseY, sz);
            // Orienté vers le centre de l'anneau (+Z local regarde vers la piste)
            standRoot.rotation.y = Math.atan2(-sx, -sz);

            const width = 8.4;
            const depth = 3.8;

            // Coque inférieure anti-gravité
            const hull = new THREE.Mesh(new THREE.BoxGeometry(width, 0.42, depth), hullMat);
            hull.position.y = 0;
            standRoot.add(hull);

            // Bordure néon avant et arrière
            const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.12, 0.14), neonCyanMat);
            frontTrim.position.set(0, 0.14, depth * 0.5);
            standRoot.add(frontTrim);

            const backTrim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.12, 0.14), neonAmberMat);
            backTrim.position.set(0, 0.14, -depth * 0.5);
            standRoot.add(backTrim);

            // Ailerons stabilisateurs latéraux
            for (const side of [-1, 1]) {
                const fin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, depth * 0.85), deckMat);
                fin.position.set(side * (width * 0.5 + 0.2), 0.05, 0);
                fin.rotation.z = -side * 0.22;
                standRoot.add(fin);
            }

            // 4 propulseurs anti-gravité sous la tribune
            const flames = [];
            for (const tx of [-width * 0.36, width * 0.36]) {
                for (const tz of [-depth * 0.3, depth * 0.3]) {
                    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.28, 12), deckMat);
                    pod.position.set(tx, -0.32, tz);
                    standRoot.add(pod);

                    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 12), neonCyanMat);
                    core.position.set(tx, -0.46, tz);
                    standRoot.add(core);

                    const flameGeo = new THREE.ConeGeometry(0.26, 0.85, 10);
                    flameGeo.rotateX(Math.PI);
                    flameGeo.translate(0, -0.42, 0);
                    const flame = new THREE.Mesh(flameGeo, thrusterFlameMat);
                    flame.position.set(tx, -0.46, tz);
                    standRoot.add(flame);
                    flames.push(flame);
                }
            }

            // 3 gradins étagés pour les spectateurs
            const tiers = [
                { y: 0.34, z: 0.95, h: 0.26, d: 1.05 },
                { y: 0.62, z: -0.05, h: 0.54, d: 1.05 },
                { y: 0.9, z: -1.05, h: 0.82, d: 1.05 }
            ];

            for (const t of tiers) {
                const tierMesh = new THREE.Mesh(new THREE.BoxGeometry(width - 0.5, t.h, t.d), stepMat);
                tierMesh.position.set(0, 0.21 + t.h * 0.5, t.z);
                standRoot.add(tierMesh);
            }

            // Garde-corps vitré lumineux à l'avant
            const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.3, 0.62), glassRailMat);
            frontGlass.position.set(0, 0.54, depth * 0.5 - 0.06);
            standRoot.add(frontGlass);

            const topRail = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, 0.07, 0.07), neonCyanMat);
            topRail.position.set(0, 0.86, depth * 0.5 - 0.06);
            standRoot.add(topRail);

            // Toit flottant / auvent sci-fi à l'arrière
            for (const px of [-width * 0.44, width * 0.44]) {
                const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.35, 0.16), hullMat);
                pillar.position.set(px, 1.38, -depth * 0.44);
                standRoot.add(pillar);
            }
            const canopy = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.14, 1.65), hullMat);
            canopy.position.set(0, 2.55, -depth * 0.26);
            canopy.rotation.x = 0.12;
            standRoot.add(canopy);

            const canopyNeon = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.06, 0.08), neonCyanMat);
            canopyNeon.position.set(0, 2.46, -depth * 0.26 + 0.8);
            standRoot.add(canopyNeon);

            // Spectateurs Martiens dans les gradins
            const spectators = [];
            const rowSpecs = [
                { baseY: 0.47, z: 0.95, count: 4 },
                { baseY: 0.75, z: -0.05, count: 4 },
                { baseY: 1.03, z: -1.05, count: 3 }
            ];

            let specCounter = 0;
            for (let rIdx = 0; rIdx < rowSpecs.length; rIdx++) {
                const row = rowSpecs[rIdx];
                const usableW = width - 1.8;
                for (let c = 0; c < row.count; c++) {
                    const frac = row.count > 1 ? c / (row.count - 1) - 0.5 : 0;
                    const jitterX = Math.sin(sIdx * 7 + specCounter * 3.1) * 0.24;
                    const mx = frac * usableW + jitterX;
                    const mz = row.z + Math.cos(specCounter * 2.3) * 0.08;

                    const skinMat = new THREE.MeshStandardMaterial({
                        color: skinPalette[(sIdx + specCounter) % skinPalette.length],
                        roughness: 0.45
                    });
                    const jerseyMat = new THREE.MeshStandardMaterial({
                        color: shirtPalette[(sIdx * 2 + specCounter) % shirtPalette.length],
                        roughness: 0.5
                    });

                    const martian = new THREE.Group();
                    martian.position.set(mx, row.baseY, mz);

                    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 0.46, 10), jerseyMat);
                    body.position.y = 0.23;
                    martian.add(body);

                    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), skinMat);
                    head.scale.set(1.12, 0.95, 1.0);
                    head.position.y = 0.62;
                    martian.add(head);

                    for (const ex of [-0.085, 0.085]) {
                        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), eyeWhite);
                        eye.position.set(ex, 0.63, 0.21);
                        martian.add(eye);

                        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), eyePupil);
                        pupil.position.set(ex, 0.63, 0.255);
                        martian.add(pupil);

                        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.18, 6), skinMat);
                        stalk.position.set(ex * 1.25, 0.9, 0);
                        stalk.rotation.z = ex > 0 ? -0.25 : 0.25;
                        martian.add(stalk);

                        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), neonCyanMat);
                        tip.position.set(ex * 1.48, 0.99, 0);
                        martian.add(tip);
                    }

                    const leftArmPivot = new THREE.Group();
                    leftArmPivot.position.set(-0.22, 0.4, 0);
                    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 6), skinMat);
                    leftArm.position.y = -0.12;
                    leftArmPivot.add(leftArm);
                    martian.add(leftArmPivot);

                    const rightArmPivot = new THREE.Group();
                    rightArmPivot.position.set(0.22, 0.4, 0);
                    const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 6), skinMat);
                    rightArm.position.y = -0.12;
                    rightArmPivot.add(rightArm);

                    // Certains spectateurs agitent un petit fanion lumineux
                    if (specCounter % 3 === 0) {
                        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), hullMat);
                        pole.position.set(0, -0.34, 0);
                        rightArmPivot.add(pole);

                        const flag = new THREE.Mesh(
                            new THREE.PlaneGeometry(0.24, 0.15),
                            specCounter % 2 === 0 ? neonAmberMat : neonCyanMat
                        );
                        flag.position.set(0.12, -0.44, 0);
                        rightArmPivot.add(flag);
                    }
                    martian.add(rightArmPivot);

                    standRoot.add(martian);
                    spectators.push({
                        group: martian,
                        leftArm: leftArmPivot,
                        rightArm: rightArmPivot,
                        baseY: row.baseY,
                        phase: sIdx * 1.3 + specCounter * 0.85,
                        bothArms: specCounter % 2 === 0
                    });
                    specCounter++;
                }
            }

            this.fixedGroup.add(standRoot);
            this.grandstands.push({
                root: standRoot,
                angle: ang,
                baseY,
                baseRotY: standRoot.rotation.y,
                phase: sIdx * 1.25,
                flames,
                spectators
            });
        });
    }

    createRaceCar(cfg) {
        const root = new THREE.Group();
        const chassisGroup = new THREE.Group();
        root.add(chassisGroup);

        const bodyMat = new THREE.MeshStandardMaterial({
            color: cfg.body,
            metalness: 0.65,
            roughness: 0.24
        });
        const accentMat = new THREE.MeshStandardMaterial({
            color: cfg.accent,
            metalness: 0.5,
            roughness: 0.3
        });
        const darkMetalMat = new THREE.MeshStandardMaterial({
            color: 0x0f172a,
            metalness: 0.8,
            roughness: 0.35
        });
        const tireMat = new THREE.MeshStandardMaterial({
            color: 0x111827,
            roughness: 0.88
        });
        const rimMat = new THREE.MeshStandardMaterial({
            color: 0xe2e8f0,
            metalness: 0.85,
            roughness: 0.2
        });
        const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
        const flameMat = new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.88
        });

        const mainBody = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.36, 2.25), bodyMat);
        mainBody.position.set(0, 0.36, -0.05);
        mainBody.castShadow = true;
        chassisGroup.add(mainBody);

        const nose = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.78), bodyMat);
        nose.position.set(0, 0.3, 1.32);
        nose.rotation.x = 0.08;
        chassisGroup.add(nose);

        const frontWing = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.07, 0.34), accentMat);
        frontWing.position.set(0, 0.2, 1.66);
        chassisGroup.add(frontWing);

        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 2.1), accentMat);
        stripe.position.set(0, 0.37, 0.05);
        chassisGroup.add(stripe);

        for (const sx of [-0.66, 0.66]) {
            const pod = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 1.25), accentMat);
            pod.position.set(sx, 0.33, -0.1);
            chassisGroup.add(pod);
        }

        for (const sx of [-0.42, 0.42]) {
            const strut = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.24), darkMetalMat);
            strut.position.set(sx, 0.68, -1.04);
            strut.rotation.x = -0.18;
            chassisGroup.add(strut);
        }
        const rearWing = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.08, 0.38), accentMat);
        rearWing.position.set(0, 0.9, -1.1);
        rearWing.rotation.x = 0.14;
        chassisGroup.add(rearWing);

        for (const hx of [-0.34, 0.34]) {
            const light = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.06), headlightMat);
            light.position.set(hx, 0.33, 1.7);
            chassisGroup.add(light);
        }

        const flames = [];
        for (const ex of [-0.26, 0.26]) {
            const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.28, 10), darkMetalMat);
            pipe.rotation.x = Math.PI / 2;
            pipe.position.set(ex, 0.36, -1.24);
            chassisGroup.add(pipe);

            const flameGeo = new THREE.ConeGeometry(0.085, 0.55, 8);
            flameGeo.rotateX(-Math.PI / 2);
            flameGeo.translate(0, 0, -0.27);
            const flame = new THREE.Mesh(flameGeo, flameMat);
            flame.position.set(ex, 0.36, -1.34);
            chassisGroup.add(flame);
            flames.push(flame);
        }

        const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 8, 16), darkMetalMat);
        steeringWheel.position.set(0, 0.64, 0.54);
        steeringWheel.rotation.x = -0.45;
        chassisGroup.add(steeringWheel);

        const driverGroup = new THREE.Group();
        driverGroup.position.set(0, 0.52, 0.05);
        chassisGroup.add(driverGroup);

        const skinMat = new THREE.MeshStandardMaterial({ color: cfg.skin, roughness: 0.45 });
        const suitMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
        const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const eyePupil = new THREE.MeshBasicMaterial({ color: 0x0f172a });
        const antennaTipMat = new THREE.MeshBasicMaterial({ color: cfg.antenna });

        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.38, 12), suitMat);
        torso.position.y = 0.16;
        driverGroup.add(torso);

        for (const ax of [-0.22, 0.22]) {
            const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.38, 8), skinMat);
            arm.position.set(ax * 0.85, 0.22, 0.22);
            arm.rotation.x = 1.05;
            arm.rotation.z = ax > 0 ? 0.24 : -0.24;
            driverGroup.add(arm);
        }

        const driverHead = new THREE.Group();
        driverHead.position.y = 0.52;
        driverGroup.add(driverHead);

        const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), skinMat);
        headMesh.scale.set(1.12, 0.94, 1.0);
        driverHead.add(headMesh);

        const goggles = new THREE.Mesh(
            new THREE.BoxGeometry(0.46, 0.14, 0.14),
            new THREE.MeshBasicMaterial({
                color: 0x38bdf8,
                transparent: true,
                opacity: 0.45
            })
        );
        goggles.position.set(0, 0.02, 0.24);
        driverHead.add(goggles);

        for (const ex of [-0.1, 0.1]) {
            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), eyeWhite);
            eye.position.set(ex, 0.02, 0.24);
            driverHead.add(eye);

            const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyePupil);
            pupil.position.set(ex, 0.02, 0.295);
            driverHead.add(pupil);

            const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.22, 6), skinMat);
            stalk.position.set(ex * 1.25, 0.32, -0.02);
            stalk.rotation.z = ex > 0 ? -0.28 : 0.28;
            stalk.rotation.x = -0.2;
            driverHead.add(stalk);

            const tip = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), antennaTipMat);
            tip.position.set(ex * 1.52, 0.42, -0.06);
            driverHead.add(tip);
        }

        const wheelSpinMeshes = [];
        const frontSteerPivots = [];
        const wheelSpecs = [
            { x: -0.74, z: 0.96, front: true, r: 0.28 },
            { x: 0.74, z: 0.96, front: true, r: 0.28 },
            { x: -0.78, z: -0.82, front: false, r: 0.32 },
            { x: 0.78, z: -0.82, front: false, r: 0.32 }
        ];

        for (const ws of wheelSpecs) {
            const steerPivot = new THREE.Group();
            steerPivot.position.set(ws.x, ws.r, ws.z);
            root.add(steerPivot);

            const spinGroup = new THREE.Group();
            steerPivot.add(spinGroup);

            const tire = new THREE.Mesh(
                new THREE.CylinderGeometry(ws.r, ws.r, 0.24, 16),
                tireMat
            );
            tire.rotation.z = Math.PI / 2;
            tire.castShadow = true;
            spinGroup.add(tire);

            const rim = new THREE.Mesh(
                new THREE.CylinderGeometry(ws.r * 0.55, ws.r * 0.55, 0.255, 10),
                rimMat
            );
            rim.rotation.z = Math.PI / 2;
            spinGroup.add(rim);

            const spoke = new THREE.Mesh(
                new THREE.BoxGeometry(0.265, ws.r * 0.95, 0.05),
                accentMat
            );
            spinGroup.add(spoke);

            wheelSpinMeshes.push({ mesh: spinGroup, radius: ws.r });
            if (ws.front) {
                frontSteerPivots.push(steerPivot);
            }
        }

        return {
            root,
            chassisGroup,
            driverHead,
            flames,
            wheelSpinMeshes,
            frontSteerPivots
        };
    }

    setupRacers() {
        const count = RACER_CONFIGS.length;
        for (let i = 0; i < count; i++) {
            const car = this.createRaceCar(RACER_CONFIGS[i]);
            this.raceGroup.add(car.root);

            const laneFrac = (i + 0.5) / count;
            const startRadius = this.innerTrackR + laneFrac * this.trackWidth;
            const startAngle = -0.14 * (i + 1) - (i % 2) * 0.05;

            this.racers.push({
                ...car,
                index: i,
                angle: startAngle,
                startAngle,
                radius: startRadius,
                startRadius,
                targetRadius: startRadius,
                radialVel: 0,
                speed: 0,
                targetSpeed: 18 + Math.random() * 8,
                speedTimer: 0.2 + Math.random() * 0.8,
                laneTimer: 1.0 + Math.random() * 2.0,
                bobPhase: i * 1.17
            });
        }
        this.syncTransforms(0);
    }

    startRace(animate = true) {
        this.active = true;
        this.raceGroup.visible = true;
        this.fixedGroup.visible = true;

        if (animate) {
            this.spawnProgress = 0.01;
            for (const r of this.racers) {
                r.angle = r.startAngle;
                r.radius = r.startRadius;
                r.targetRadius = r.startRadius;
                r.radialVel = 0;
                r.speed = 4 + Math.random() * 4;
                r.targetSpeed = 20 + Math.random() * 10;
                r.speedTimer = 0.35 + Math.random() * 0.7;
            }
        } else {
            this.spawnProgress = 1;
            for (const r of this.racers) {
                r.speed = 18 + Math.random() * 8;
                r.targetSpeed = 16 + Math.random() * 12;
            }
        }
        this.syncTransforms(0);
    }

    reset() {
        this.active = false;
        this.spawnProgress = 0;
        this.raceGroup.visible = false;
        this.fixedGroup.visible = false;
    }

    syncTransforms(dt) {
        const scaleEase = this.spawnProgress < 1
            ? Math.max(0.001, 1 - Math.pow(1 - this.spawnProgress, 3))
            : 1;

        this.fixedGroup.scale.setScalar(scaleEase);

        // Pulsation subtile des feux verts de départ
        for (const light of this.startLights) {
            const pulse = 0.75 + Math.sin(this.raceTime * 5 + light.index * 0.6) * 0.25;
            light.mat.color.setRGB(0.13 * pulse, 0.85 * pulse, 0.38 * pulse);
        }

        // Mise à jour des bolides
        for (const r of this.racers) {
            r.root.scale.setScalar(scaleEase);
            r.root.position.set(
                Math.cos(r.angle) * r.radius,
                0.03,
                Math.sin(r.angle) * r.radius
            );

            const driftAngle = Math.atan2(r.radialVel, Math.max(4, r.speed));
            r.root.rotation.y = -r.angle + driftAngle;

            const accel = r.targetSpeed - r.speed;
            r.chassisGroup.rotation.z = THREE.MathUtils.clamp(-r.radialVel * 0.045, -0.16, 0.16);
            r.chassisGroup.rotation.x = THREE.MathUtils.clamp(-accel * 0.008, -0.08, 0.08);
            r.chassisGroup.position.y = Math.abs(Math.sin(this.raceTime * 28 + r.bobPhase)) * 0.018;

            r.driverHead.rotation.y = THREE.MathUtils.clamp(driftAngle * 1.4, -0.45, 0.45);
            r.driverHead.rotation.z = Math.sin(this.raceTime * 16 + r.bobPhase) * 0.05;

            for (const pivot of r.frontSteerPivots) {
                pivot.rotation.y = THREE.MathUtils.clamp(driftAngle * 1.35, -0.42, 0.42);
            }
            if (dt > 0) {
                for (const w of r.wheelSpinMeshes) {
                    w.mesh.rotation.x += (r.speed * dt) / w.radius;
                }
            }

            const boostFactor = THREE.MathUtils.clamp((r.speed - 12) / 18 + Math.max(0, accel) * 0.06, 0.25, 1.55);
            for (const flame of r.flames) {
                const flicker = 0.85 + Math.sin(this.raceTime * 45 + r.bobPhase) * 0.22;
                flame.scale.set(
                    0.75 + boostFactor * 0.3,
                    0.75 + boostFactor * 0.3,
                    boostFactor * flicker
                );
            }
        }

        // Animation des tribunes volantes et des spectateurs Martiens
        const twoPi = Math.PI * 2;
        const ringRotY = this.rotatingRingGroup.rotation.y;

        for (const stand of this.grandstands) {
            // Flottement anti-gravité doux
            stand.root.position.y = stand.baseY + Math.sin(this.raceTime * 1.65 + stand.phase) * 0.28;
            stand.root.rotation.z = Math.sin(this.raceTime * 1.2 + stand.phase) * 0.024;
            stand.root.rotation.x = Math.cos(this.raceTime * 1.35 + stand.phase) * 0.02;

            for (let f = 0; f < stand.flames.length; f++) {
                const fScale = 0.85 + Math.sin(this.raceTime * 24 + stand.phase + f) * 0.22;
                stand.flames[f].scale.set(1, fScale, 1);
            }

            // Détecte si une voiture passe juste devant la tribune pour redoubler d'enthousiasme
            let carNearby = false;
            for (const r of this.racers) {
                const carWorldAngle = r.angle - ringRotY;
                let diff = ((carWorldAngle - stand.angle + Math.PI) % twoPi) - Math.PI;
                if (diff < -Math.PI) diff += twoPi;
                if (Math.abs(diff) < 0.35) {
                    carNearby = true;
                    break;
                }
            }

            const cheerBoost = carNearby ? 1.45 : 1.0;
            for (const spec of stand.spectators) {
                const jump = Math.abs(Math.sin(this.raceTime * 5.2 * cheerBoost + spec.phase)) * 0.16 * cheerBoost;
                spec.group.position.y = spec.baseY + jump;

                const wave = Math.sin(this.raceTime * 10.5 * cheerBoost + spec.phase) * 0.38;
                spec.rightArm.rotation.z = 2.55 - wave;
                if (spec.bothArms) {
                    spec.leftArm.rotation.z = -2.55 + wave;
                } else {
                    spec.leftArm.rotation.z = -0.35 + Math.sin(this.raceTime * 4 + spec.phase) * 0.12;
                }
            }
        }
    }

    update(dt) {
        if (!this.active) return;

        this.raceTime += dt;
        if (this.spawnProgress < 1) {
            this.spawnProgress = Math.min(1, this.spawnProgress + dt * 1.4);
        }

        const twoPi = Math.PI * 2;

        for (let i = 0; i < this.racers.length; i++) {
            const r = this.racers[i];

            r.speedTimer -= dt;
            if (r.speedTimer <= 0) {
                const roll = Math.random();
                if (roll < 0.24) {
                    r.targetSpeed = 26 + Math.random() * 6.5;
                    r.speedTimer = 0.65 + Math.random() * 0.9;
                } else if (roll < 0.44) {
                    r.targetSpeed = 12.5 + Math.random() * 4.5;
                    r.speedTimer = 0.45 + Math.random() * 0.75;
                } else {
                    r.targetSpeed = 17 + Math.random() * 9.5;
                    r.speedTimer = 0.6 + Math.random() * 1.3;
                }
            }

            let overtaking = false;
            for (let j = 0; j < this.racers.length; j++) {
                if (i === j) continue;
                const other = this.racers[j];

                let deltaAngle = (other.angle - r.angle) % twoPi;
                if (deltaAngle < 0) deltaAngle += twoPi;

                if (deltaAngle > 0.02 && deltaAngle < 0.42 && Math.abs(other.radius - r.radius) < 2.5) {
                    overtaking = true;
                    const midTrack = (this.innerTrackR + this.outerTrackR) * 0.5;
                    const passOffset = 3.2 + Math.random() * 1.4;
                    if (other.radius > midTrack) {
                        r.targetRadius = Math.max(this.innerTrackR, other.radius - passOffset);
                    } else {
                        r.targetRadius = Math.min(this.outerTrackR, other.radius + passOffset);
                    }
                    r.laneTimer = 1.1 + Math.random() * 1.2;
                    if (r.speed <= other.speed) {
                        r.targetSpeed = Math.min(32.5, other.speed + 3.5 + Math.random() * 3.0);
                    }
                    break;
                }
            }

            if (!overtaking) {
                r.laneTimer -= dt;
                if (r.laneTimer <= 0) {
                    r.targetRadius = this.innerTrackR + Math.random() * this.trackWidth;
                    r.laneTimer = 1.4 + Math.random() * 2.6;
                }
            }

            const accelRate = r.targetSpeed > r.speed ? 2.4 : 3.8;
            r.speed += (r.targetSpeed - r.speed) * Math.min(1, dt * accelRate);

            const desiredRadialVel = (r.targetRadius - r.radius) * 2.2;
            r.radialVel += (desiredRadialVel - r.radialVel) * Math.min(1, dt * 4.5);
            r.radius = THREE.MathUtils.clamp(
                r.radius + r.radialVel * dt,
                this.innerTrackR,
                this.outerTrackR
            );

            const omega = r.speed / Math.max(10, r.radius);
            r.angle = (r.angle + omega * dt) % twoPi;
        }

        this.syncTransforms(dt);
    }
}