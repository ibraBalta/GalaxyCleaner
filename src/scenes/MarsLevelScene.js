import * as THREE from 'three';
import { PlanetLevelScene } from './PlanetLevelScene.js';
import { createSeededRandom } from './planetHelpers.js';

function marsDeterministic01(n) {
    let x = Math.imul((n + 1) ^ 0x27d4eb2d, 0x85ebca6b) >>> 0;
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35) >>> 0;
    x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
}

export class MarsLevelScene extends PlanetLevelScene {
    constructor(vehicle, onHUDChange, itemConfig = {}) {
        const userOnWorldCleared = itemConfig.onWorldCleared;
        super(vehicle, onHUDChange, {
            ...itemConfig,
            saveKey: 'gc_world_mars_v1',
            skyColor: 0xb84a27,
            fogNear: 40,
            fogFar: 105,
            groundColor: 0x9e3b1e,
            groundRoughness: 0.95,
            fenceStyle: 'canyon',
            wallBaseColor: 0x5c2010,
            wallTopColor: 0x82311a,
            padRingColor: 0x38bdf8,
            shipAccentColor: 0x38bdf8,
            geometry: itemConfig.geometry || new THREE.OctahedronGeometry(0.35, 0),
            pileCount: itemConfig.pileCount ?? 54,
            onWorldCleared: () => {
                this.spawnMartianColony(true);
                userOnWorldCleared?.();
            }
        });

        this.ufoTime = 0;
        this.rocks = [];
        this.ufos = [];
        this.ejectCooldown = new Float32Array(this.itemConfig.count);

        this.colonyActive = false;
        this.colonyGrowth = 0;
        this.colonyGroup = new THREE.Group();
        this.colonyGroup.visible = false;
        this.scene.add(this.colonyGroup);

        this.martians = [];
        this.martianDomes = [];
        this.celebrationParticles = [];
        this.borderBeacons = [];
        this.outerSceneryGroup = new THREE.Group();
        this.scene.add(this.outerSceneryGroup);

        this.setupMarsProps();
        this.setupPerimeterBorders();
        this.setupOuterMarsScenery();
        this.arrangeFixedMarsPiles();
        this.pushInitialItemsOutOfRocks();
        this.setupRoamingUFOs();
        this.setupMartianCivilization();

        if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.spawnMartianColony(false);
        }
    }

    getFixedMarsPileCenters() {
        const half = this.arenaHalfSize || 45;
        const limit = half - 5.5;
        const centers = [];
        const totalPiles = this.itemConfig.pileCount || 54;

        const cols = 8;
        const rows = 8;
        const cellW = (limit * 2) / cols;
        const cellD = (limit * 2) / rows;

        let idx = 0;
        for (let r = 0; r < rows && centers.length < totalPiles; r++) {
            for (let c = 0; c < cols && centers.length < totalPiles; c++) {
                const jx = (marsDeterministic01(idx * 11 + 1) * 2 - 1) * (cellW * 0.32);
                const jz = (marsDeterministic01(idx * 11 + 2) * 2 - 1) * (cellD * 0.32);
                const px = -limit + (c + 0.5) * cellW + jx;
                const pz = -limit + (r + 0.5) * cellD + jz;
                const radius = 3.2 + marsDeterministic01(idx * 11 + 3) * 1.9;
                const height = 1.4 + marsDeterministic01(idx * 11 + 4) * 1.4;
                idx++;

                if (Math.hypot(px - this.basePos.x, pz - this.basePos.z) < this.safeShipDistance + radius + 1.5) {
                    continue;
                }

                centers.push({ x: px, z: pz, radius, height });
            }
        }

        let extra = 0;
        while (centers.length < totalPiles && extra < 120) {
            const ang = extra * 2.399963229728653;
            const radNorm = Math.sqrt((extra + 0.5) / 120);
            const dist = this.safeShipDistance + 4.0 + radNorm * (limit - this.safeShipDistance - 4.0);
            const px = Math.max(-limit, Math.min(limit, Math.cos(ang) * dist));
            const pz = Math.max(-limit, Math.min(limit, Math.sin(ang) * dist));
            const radius = 3.4 + marsDeterministic01(500 + extra * 3) * 1.6;
            const height = 1.5 + marsDeterministic01(501 + extra * 3) * 1.2;
            extra++;

            if (Math.hypot(px - this.basePos.x, pz - this.basePos.z) < this.safeShipDistance + radius + 1.5) {
                continue;
            }
            centers.push({ x: px, z: pz, radius, height });
        }

        return centers;
    }

    arrangeFixedMarsPiles() {
        const count = this.itemConfig.count;
        const limit = (this.arenaHalfSize || 45) - 1.2;
        const piles = this.getFixedMarsPileCenters();
        if (!piles.length) return;

        const itemsPerPile = Math.ceil(count / piles.length);

        for (let i = 0; i < count; i++) {
            const pIdx = i % piles.length;
            const slot = Math.floor(i / piles.length);
            const pile = piles[pIdx];

            const angle = i * 2.399963229728653;
            const rNorm = Math.sqrt(((slot % itemsPerPile) + 0.5) / itemsPerPile);
            let x = pile.x + Math.cos(angle) * rNorm * pile.radius;
            let z = pile.z + Math.sin(angle) * rNorm * pile.radius;

            const distToShip = Math.hypot(x - this.basePos.x, z - this.basePos.z);
            if (distToShip < this.safeShipDistance) {
                const safeAngle = marsDeterministic01(i * 19 + 7) * Math.PI * 2;
                const safeDist = this.safeShipDistance + 2.0 + marsDeterministic01(i * 19 + 8) * 6.0;
                x = this.basePos.x + Math.cos(safeAngle) * safeDist;
                z = this.basePos.z + Math.sin(safeAngle) * safeDist;
            }

            x = Math.max(-limit, Math.min(limit, x));
            z = Math.max(-limit, Math.min(limit, z));

            this.posX[i] = x;
            this.posZ[i] = z;
            this.posY[i] = this.radiusArr[i] + (1 - rNorm) * pile.height;
            this.velX[i] = this.velY[i] = this.velZ[i] = 0;
            this.syncInstanceMatrix(i);
        }

        this.instancedItems.instanceMatrix.needsUpdate = true;
    }

    getDomeCeilingAt(hx, hz, scale, mx, mz) {
        const domeRadius = 2.55 * scale;
        const dx = mx - hx;
        const dz = mz - hz;
        const distSq = dx * dx + dz * dz;
        const rSq = domeRadius * domeRadius;
        if (distSq >= rSq) return null;
        const domeBaseY = 0.32 * scale;
        const h = Math.sqrt(rSq - distSq);
        return domeBaseY + h;
    }

    computeMartianMaxJump(mx, mz) {
        const defaultJump = 0.55;
        const martianHeight = 1.85;
        let maxAllowedJump = defaultJump;

        for (const d of this.martianDomes) {
            const hx = d.mesh.position.x;
            const hz = d.mesh.position.z;
            const ceiling = this.getDomeCeilingAt(hx, hz, d.targetScale, mx, mz);
            if (ceiling !== null) {
                const safeJump = Math.max(0, ceiling - martianHeight - 0.08);
                maxAllowedJump = Math.min(maxAllowedJump, safeJump);
            }
        }
        return maxAllowedJump;
    }

    getSafeMartianSpot(mx, mz, shipSafeRadius) {
        let x = mx;
        let z = mz;
        const minMartianR = 0.55;

        for (const d of this.martianDomes) {
            const hx = d.mesh.position.x;
            const hz = d.mesh.position.z;
            const clearR = 2.55 * d.targetScale + minMartianR;
            const dx = x - hx;
            const dz = z - hz;
            const dist = Math.hypot(dx, dz);
            if (dist < clearR) {
                const ang = dist > 0.001 ? Math.atan2(dz, dx) : Math.atan2(z - this.basePos.z, x - this.basePos.x);
                x = hx + Math.cos(ang) * clearR;
                z = hz + Math.sin(ang) * clearR;
            }
        }

        for (const rock of this.rocks) {
            const clearR = rock.radius + minMartianR;
            const dx = x - rock.x;
            const dz = z - rock.z;
            const dist = Math.hypot(dx, dz);
            if (dist < clearR) {
                const ang = dist > 0.001 ? Math.atan2(dz, dx) : 0;
                x = rock.x + Math.cos(ang) * clearR;
                z = rock.z + Math.sin(ang) * clearR;
            }
        }

        const sdx = x - this.basePos.x;
        const sdz = z - this.basePos.z;
        const sDist = Math.hypot(sdx, sdz);
        if (sDist < shipSafeRadius) {
            const ang = sDist > 0.001 ? Math.atan2(sdz, sdx) : 0.4;
            x = this.basePos.x + Math.cos(ang) * shipSafeRadius;
            z = this.basePos.z + Math.sin(ang) * shipSafeRadius;
        }

        const limit = (this.arenaHalfSize || 42) - 2.0;
        x = Math.max(-limit, Math.min(limit, x));
        z = Math.max(-limit, Math.min(limit, z));
        return [x, z];
    }

    setupOuterMarsScenery() {
        const half = this.arenaHalfSize || 45;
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
            this.outerSceneryGroup.add(mesa);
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
            this.outerSceneryGroup.add(rim);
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

            this.outerSceneryGroup.add(station);
        });
    }

    setupMarsProps() {
        const half = this.arenaHalfSize || 42;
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
            if (Math.hypot(rx - this.basePos.x, rz - this.basePos.z) < this.safeShipDistance + radius) continue;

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

            this.scene.add(cluster);
            this.rocks.push({
                x: rx,
                z: rz,
                radius: radius * 0.92,
                height: mainH * 0.92
            });
        }
    }

    setupPerimeterBorders() {
        const half = this.arenaHalfSize || 42;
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

                this.borderBeacons.push({ lamp, phase: (x + z) * 0.15 });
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

        this.scene.add(borderGroup);
    }

    setupMartianCivilization() {
        const half = this.arenaHalfSize || 42;
        const southClearEdge = half - 8.0;

        const domeGlassMat = new THREE.MeshPhysicalMaterial({
            color: 0x7dd3fc,
            emissive: 0x0369a1,
            emissiveIntensity: 0.25,
            transparent: true,
            opacity: 0.48,
            roughness: 0.12
        });
        const houseWallMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.35 });
        const roofAccentMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
        const neonCyanMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        const grassMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 });

        const nearHouseDist = (this.baseRadius || 4.5) + 4.8;
        const nearHouseX = this.basePos.x + nearHouseDist * 0.78;
        const nearHouseZ = this.basePos.z + nearHouseDist * 0.62;

        const houseSpots = [
            [nearHouseX, nearHouseZ, 0.95, Math.atan2(this.basePos.x - nearHouseX, this.basePos.z - nearHouseZ)],
            [14, 14, 1.15, -0.6],
            [28, -2, 1.0, -1.2],
            [-26, 18, 1.1, 0.7],
            [2, -32, 1.05, 0.2],
            [26, 22, 0.95, -2.2],
            [52, -16, 1.35, -1.5],
            [52, 14, 1.35, -1.7],
            [-12, -52, 1.4, 0.1],
            [20, -52, 1.3, -0.2]
        ];

        for (const [hx, hz, scale, rotY] of houseSpots) {
            if (hz + 4.5 * scale > southClearEdge) continue;

            const house = new THREE.Group();
            house.position.set(hx, 0, hz);
            house.rotation.y = rotY;

            const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.35, 24), houseWallMat);
            base.position.y = 0.175;
            base.receiveShadow = true;
            house.add(base);

            const lawn = new THREE.Mesh(new THREE.CircleGeometry(2.45, 24), grassMat);
            lawn.rotation.x = -Math.PI / 2;
            lawn.position.y = 0.36;
            house.add(lawn);

            const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 1.35, 16), houseWallMat);
            pod.position.y = 1.0;
            pod.castShadow = true;
            house.add(pod);

            const cap = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), roofAccentMat);
            cap.position.y = 1.65;
            house.add(cap);

            const door = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.95, 0.9), houseWallMat);
            door.position.set(0, 0.8, 1.45);
            house.add(door);

            const doorGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.65), neonCyanMat);
            doorGlow.position.set(0, 0.8, 1.91);
            house.add(doorGlow);

            const dome = new THREE.Mesh(
                new THREE.SphereGeometry(2.55, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
                domeGlassMat
            );
            dome.position.y = 0.32;
            house.add(dome);

            const ring = new THREE.Mesh(new THREE.TorusGeometry(2.58, 0.08, 8, 32), neonCyanMat);
            ring.rotation.x = Math.PI / 2;
            ring.position.y = 0.36;
            house.add(ring);

            this.colonyGroup.add(house);
            this.martianDomes.push({ mesh: house, targetScale: scale });
        }

        const skinColors = [0x4ade80, 0x2dd4bf, 0xa3e635, 0x38bdf8];
        const suitMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4 });
        const eyeWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const eyePupil = new THREE.MeshBasicMaterial({ color: 0x0f172a });

        const shipSafeRadius = (this.baseRadius || 8.0) + 3.2;
        const nearShipAngles = [0.2, 1.05, 1.9, 4.45, 5.3, 5.95];
        const nearShipSpots = nearShipAngles
            .map((ang, i) => {
                const dist = shipSafeRadius + (i % 2) * 1.4;
                const sx = this.basePos.x + Math.cos(ang) * dist;
                const sz = this.basePos.z + Math.sin(ang) * dist;
                if (sx < this.basePos.x && sz < this.basePos.z) return null;
                return [sx, sz];
            })
            .filter(Boolean);

        const rawMartianSpots = [
            ...nearShipSpots,
            [9.5, 12.5], [18.5, 11.5], [12.0, 19.5],
            [23.5, -5.5], [24.0, 2.5],
            [-21.5, 16.5], [-30.5, 16.0],
            [0, -27], [6, -29],
            [22.5, 19.0], [-8, 22], [19, 7.5]
        ];

        const martianSpots = rawMartianSpots.map(([mx, mz]) => this.getSafeMartianSpot(mx, mz, shipSafeRadius));

        martianSpots.forEach(([mx, mz], idx) => {
            if (mz > southClearEdge) return;

            const skinMat = new THREE.MeshStandardMaterial({
                color: skinColors[idx % skinColors.length],
                roughness: 0.45
            });

            const martian = new THREE.Group();
            martian.position.set(mx, 0, mz);
            martian.rotation.y = Math.atan2(this.basePos.x - mx, this.basePos.z - mz);

            const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.72, 12), suitMat);
            body.position.y = 0.56;
            body.castShadow = true;
            martian.add(body);

            for (const lx of [-0.14, 0.14]) {
                const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.32, 8), suitMat);
                leg.position.set(lx, 0.16, 0);
                martian.add(leg);
            }

            const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 14), skinMat);
            head.scale.set(1.12, 0.95, 1.0);
            head.position.y = 1.18;
            head.castShadow = true;
            martian.add(head);

            for (const ex of [-0.13, 0.13]) {
                const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), eyeWhite);
                eye.position.set(ex, 1.2, 0.31);
                martian.add(eye);

                const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyePupil);
                pupil.position.set(ex, 1.2, 0.38);
                martian.add(pupil);

                const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.28, 6), skinMat);
                stalk.position.set(ex * 1.2, 1.62, 0);
                stalk.rotation.z = ex > 0 ? -0.25 : 0.25;
                martian.add(stalk);

                const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), neonCyanMat);
                tip.position.set(ex * 1.45, 1.76, 0);
                martian.add(tip);
            }

            const leftArmPivot = new THREE.Group();
            leftArmPivot.position.set(-0.34, 0.82, 0);
            const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.45, 8), skinMat);
            leftArm.position.y = -0.18;
            leftArmPivot.add(leftArm);
            martian.add(leftArmPivot);

            const rightArmPivot = new THREE.Group();
            rightArmPivot.position.set(0.34, 0.82, 0);
            const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.45, 8), skinMat);
            rightArm.position.y = -0.18;
            rightArmPivot.add(rightArm);
            martian.add(rightArmPivot);

            this.colonyGroup.add(martian);
            this.martians.push({
                group: martian,
                leftArm: leftArmPivot,
                rightArm: rightArmPivot,
                baseX: mx,
                baseZ: mz,
                phase: idx * 0.95,
                jumpSpeed: 4.5 + (idx % 3) * 0.8,
                maxJump: this.computeMartianMaxJump(mx, mz)
            });
        });
    }

    spawnCelebrationBurst() {
        const colors = [0x4ade80, 0x38bdf8, 0xf97316, 0xfacc15, 0xffffff];
        const geo = new THREE.OctahedronGeometry(0.26, 0);

        for (let i = 0; i < 95; i++) {
            const mat = new THREE.MeshBasicMaterial({
                color: colors[i % colors.length],
                transparent: true,
                opacity: 1
            });
            const mesh = new THREE.Mesh(geo, mat);
            const angle = marsDeterministic01(900 + i * 5) * Math.PI * 2;
            const radius = marsDeterministic01(901 + i * 5) * (this.arenaHalfSize - 4);
            mesh.position.set(Math.cos(angle) * radius, 0.5 + marsDeterministic01(902 + i * 5) * 1.5, Math.sin(angle) * radius);
            this.scene.add(mesh);

            this.celebrationParticles.push({
                mesh,
                vx: (marsDeterministic01(903 + i * 5) - 0.5) * 8,
                vy: 7 + marsDeterministic01(904 + i * 5) * 9,
                vz: (marsDeterministic01(905 + i * 5) - 0.5) * 8,
                rotSpeed: 4 + marsDeterministic01(906 + i * 5) * 6,
                life: 0,
                maxLife: 1.8 + marsDeterministic01(907 + i * 5) * 0.9
            });
        }
    }

    spawnMartianColony(animate = true) {
        if (!this.colonyGroup) return;
        this.colonyActive = true;
        this.colonyGroup.visible = true;

        if (animate) {
            this.colonyGrowth = 0.01;
            this.updateColonyScale(this.colonyGrowth);
            this.spawnCelebrationBurst();
        } else {
            this.colonyGrowth = 1;
            this.updateColonyScale(1);
        }
    }

    resetMartianColony() {
        this.colonyActive = false;
        this.colonyGrowth = 0;
        if (this.colonyGroup) this.colonyGroup.visible = false;
    }

    updateColonyScale(growth) {
        const g = Math.max(0.001, growth);
        for (let i = 0; i < this.martianDomes.length; i++) {
            const d = this.martianDomes[i];
            const stagger = Math.min(1, Math.max(0, g * 1.25 - (i / this.martianDomes.length) * 0.25));
            const ease = 1 - Math.pow(1 - stagger, 3);
            d.mesh.scale.setScalar(d.targetScale * ease);
        }
        for (let i = 0; i < this.martians.length; i++) {
            const m = this.martians[i];
            const stagger = Math.min(1, Math.max(0, g * 1.3 - (i / this.martians.length) * 0.3));
            const ease = 1 - Math.pow(1 - stagger, 3);
            m.group.scale.setScalar(ease);
        }
    }

    spawnItems(forceFresh = false) {
        super.spawnItems(forceFresh);
        if (forceFresh) {
            this.arrangeFixedMarsPiles();
            this.pushInitialItemsOutOfRocks();
            this.resetMartianColony();
        } else if (this.remaining === 0 && this.cargoItems.length === 0) {
            this.spawnMartianColony?.(false);
        }
    }

    pushInitialItemsOutOfRocks() {
        if (!this.rocks.length) return;
        const limit = this.arenaHalfSize - 1.2;

        for (let i = 0; i < this.itemConfig.count; i++) {
            if (!this.active[i]) continue;
            let x = this.posX[i];
            let z = this.posZ[i];
            const r = this.radiusArr[i];
            let moved = false;

            for (const rock of this.rocks) {
                const dx = x - rock.x;
                const dz = z - rock.z;
                const minD = rock.radius + r + 0.12;
                const dSq = dx * dx + dz * dz;
                if (dSq < minD * minD) {
                    const d = Math.sqrt(dSq) || 0.001;
                    const nx = dSq > 0.0001 ? dx / d : Math.cos(i);
                    const nz = dSq > 0.0001 ? dz / d : Math.sin(i);
                    x = Math.max(-limit, Math.min(limit, rock.x + nx * minD));
                    z = Math.max(-limit, Math.min(limit, rock.z + nz * minD));
                    moved = true;
                }
            }

            if (moved) {
                this.posX[i] = x;
                this.posZ[i] = z;
                this.syncInstanceMatrix(i);
            }
        }
        this.instancedItems.instanceMatrix.needsUpdate = true;
    }

    pickRandomUFOTarget(currentX, currentZ, ufoRadius = 4.35) {
        const limit = this.arenaHalfSize - 7.5;
        const minShipClear = this.safeShipDistance + ufoRadius + 2.0;
        for (let attempt = 0; attempt < 40; attempt++) {
            const tx = (Math.random() * 2 - 1) * limit;
            const tz = (Math.random() * 2 - 1) * limit;
            if (Math.hypot(tx - this.basePos.x, tz - this.basePos.z) < minShipClear) continue;
            if (Math.hypot(tx - currentX, tz - currentZ) < 14) continue;
            return { x: tx, z: tz };
        }
        const fallbackAngle = Math.random() * Math.PI * 2;
        return {
            x: Math.max(-limit, Math.min(limit, this.basePos.x + Math.cos(fallbackAngle) * (minShipClear + 4))),
            z: Math.max(-limit, Math.min(limit, this.basePos.z + Math.sin(fallbackAngle) * (minShipClear + 4)))
        };
    }

    createUFOMesh() {
        const ufoGroup = new THREE.Group();

        const hullDarkMat = new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            metalness: 0.85,
            roughness: 0.22
        });
        const hullSilverMat = new THREE.MeshStandardMaterial({
            color: 0xcbd5e1,
            metalness: 0.82,
            roughness: 0.25
        });
        const domeMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0284c7,
            emissiveIntensity: 0.75,
            roughness: 0.12,
            metalness: 0.2
        });
        const lightCyanMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
        const lightAmberMat = new THREE.MeshBasicMaterial({ color: 0xfdba74 });

        const craft = new THREE.Group();
        craft.position.y = 7.4;

        const upperDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 2.95, 0.52, 28), hullSilverMat);
        upperDisc.position.y = 0.26;
        upperDisc.castShadow = true;
        craft.add(upperDisc);

        const lowerDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.95, 1.35, 0.45, 28), hullDarkMat);
        lowerDisc.position.y = -0.22;
        lowerDisc.castShadow = true;
        craft.add(lowerDisc);

        const dome = new THREE.Mesh(
            new THREE.SphereGeometry(1.28, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
            domeMat
        );
        dome.position.y = 0.48;
        craft.add(dome);

        const collar = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.09, 10, 28), hullDarkMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 0.5;
        craft.add(collar);

        const spinnerRing = new THREE.Group();
        const rimTorus = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.11, 10, 32), hullDarkMat);
        rimTorus.rotation.x = Math.PI / 2;
        spinnerRing.add(rimTorus);

        const lightGeo = new THREE.SphereGeometry(0.14, 10, 10);
        for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            const bulb = new THREE.Mesh(lightGeo, k % 2 === 0 ? lightCyanMat : lightAmberMat);
            bulb.position.set(Math.cos(a) * 2.92, 0.04, Math.sin(a) * 2.92);
            spinnerRing.add(bulb);
        }
        craft.add(spinnerRing);

        const emitterRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.1, 10, 24), lightCyanMat);
        emitterRing.rotation.x = Math.PI / 2;
        emitterRing.position.y = -0.44;
        craft.add(emitterRing);

        const emitterCore = new THREE.Mesh(new THREE.CircleGeometry(0.88, 24), lightCyanMat);
        emitterCore.rotation.x = Math.PI / 2;
        emitterCore.position.y = -0.45;
        craft.add(emitterCore);

        ufoGroup.add(craft);

        const beamOuter = new THREE.Mesh(
            new THREE.CylinderGeometry(0.9, 4.3, 7.1, 28, 1, true),
            new THREE.MeshBasicMaterial({
                color: 0x38bdf8,
                transparent: true,
                opacity: 0.16,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        beamOuter.position.y = 3.55;
        ufoGroup.add(beamOuter);

        const beamInner = new THREE.Mesh(
            new THREE.CylinderGeometry(0.45, 2.2, 7.1, 24, 1, true),
            new THREE.MeshBasicMaterial({
                color: 0xe0f2fe,
                transparent: true,
                opacity: 0.24,
                side: THREE.DoubleSide,
                depthWrite: false
            })
        );
        beamInner.position.y = 3.55;
        ufoGroup.add(beamInner);

        const groundHalo = new THREE.Mesh(
            new THREE.RingGeometry(3.8, 4.45, 40),
            new THREE.MeshBasicMaterial({
                color: 0x38bdf8,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.72,
                depthWrite: false
            })
        );
        groundHalo.rotation.x = -Math.PI / 2;
        groundHalo.position.y = 0.05;
        ufoGroup.add(groundHalo);

        const groundPulse = new THREE.Mesh(
            new THREE.RingGeometry(1.2, 3.8, 36),
            new THREE.MeshBasicMaterial({
                color: 0x7dd3fc,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.2,
                depthWrite: false
            })
        );
        groundPulse.rotation.x = -Math.PI / 2;
        groundPulse.position.y = 0.04;
        ufoGroup.add(groundPulse);

        this.scene.add(ufoGroup);
        return { ufoGroup, craft, spinnerRing, beamOuter, beamInner, groundHalo, groundPulse };
    }

    setupRoamingUFOs() {
        const startSpots = [
            [-10, 14],
            [18, 10],
            [12, -22]
        ];

        for (let idx = 0; idx < startSpots.length; idx++) {
            const [sx, sz] = startSpots[idx];
            const parts = this.createUFOMesh();
            parts.ufoGroup.position.set(sx, 0, sz);

            const radius = 4.35;
            const target = this.pickRandomUFOTarget(sx, sz, radius);
            this.ufos.push({
                ...parts,
                x: sx,
                z: sz,
                vx: 0,
                vz: 0,
                craftY: 7.4,
                targetX: target.x,
                targetZ: target.z,
                radius,
                speed: 4.2 + idx * 0.55,
                phase: idx * 2.1,
                pauseTimer: 0
            });
        }
    }

    onPlanetUpdate(frameDt) {
        this.ufoTime += frameDt;

        for (let b = 0; b < this.borderBeacons.length; b++) {
            const beacon = this.borderBeacons[b];
            const s = 0.85 + 0.35 * Math.sin(this.ufoTime * 3.5 + beacon.phase);
            beacon.lamp.scale.setScalar(s);
        }

        if (this.colonyActive) {
            if (this.colonyGrowth < 1) {
                this.colonyGrowth = Math.min(1, this.colonyGrowth + frameDt * 0.75);
                this.updateColonyScale(this.colonyGrowth);
            }

            for (const m of this.martians) {
                const jumpWave = Math.abs(Math.sin(this.ufoTime * m.jumpSpeed + m.phase));
                m.group.position.y = jumpWave * m.maxJump;
                m.group.position.x = m.baseX + Math.cos(this.ufoTime * 1.4 + m.phase) * 0.25;
                m.group.position.z = m.baseZ + Math.sin(this.ufoTime * 1.4 + m.phase) * 0.25;
                m.group.rotation.y += frameDt * 0.8;

                const wave = Math.sin(this.ufoTime * 9 + m.phase) * 0.35;
                m.leftArm.rotation.z = -2.5 + wave;
                m.rightArm.rotation.z = 2.5 - wave;
            }
        }

        for (let i = this.celebrationParticles.length - 1; i >= 0; i--) {
            const p = this.celebrationParticles[i];
            p.life += frameDt;
            p.vy -= 14 * frameDt;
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

        for (let i = 0; i < this.ejectCooldown.length; i++) {
            if (this.ejectCooldown[i] > 0) {
                this.ejectCooldown[i] = Math.max(0, this.ejectCooldown[i] - frameDt);
            }
        }

        for (let u = 0; u < this.ufos.length; u++) {
            const ufo = this.ufos[u];

            if (ufo.pauseTimer > 0) {
                ufo.pauseTimer -= frameDt;
                ufo.vx *= Math.pow(0.05, frameDt);
                ufo.vz *= Math.pow(0.05, frameDt);
            } else {
                const dx = ufo.targetX - ufo.x;
                const dz = ufo.targetZ - ufo.z;
                const dist = Math.hypot(dx, dz);

                if (dist < 2.2) {
                    ufo.pauseTimer = 1.2 + Math.random() * 1.8;
                    const next = this.pickRandomUFOTarget(ufo.x, ufo.z, ufo.radius);
                    ufo.targetX = next.x;
                    ufo.targetZ = next.z;
                } else {
                    const desiredVx = (dx / dist) * ufo.speed;
                    const desiredVz = (dz / dist) * ufo.speed;
                    const steer = Math.min(1, frameDt * 2.2);
                    ufo.vx += (desiredVx - ufo.vx) * steer;
                    ufo.vz += (desiredVz - ufo.vz) * steer;
                }
            }

            ufo.x += ufo.vx * frameDt;
            ufo.z += ufo.vz * frameDt;

            const bdx = ufo.x - this.basePos.x;
            const bdz = ufo.z - this.basePos.z;
            const bDist = Math.hypot(bdx, bdz);
            const minBaseDist = this.baseRadius + ufo.radius + 1.5;
            if (bDist < minBaseDist && bDist > 0.001) {
                ufo.x = this.basePos.x + (bdx / bDist) * minBaseDist;
                ufo.z = this.basePos.z + (bdz / bDist) * minBaseDist;
                const next = this.pickRandomUFOTarget(ufo.x, ufo.z, ufo.radius);
                ufo.targetX = next.x;
                ufo.targetZ = next.z;
            }

            ufo.ufoGroup.position.set(ufo.x, 0, ufo.z);

            const hoverY = 7.4 + Math.sin(this.ufoTime * 2.2 + ufo.phase) * 0.35;
            ufo.craftY = hoverY;
            ufo.craft.position.y = hoverY;
            ufo.craft.rotation.z = THREE.MathUtils.lerp(ufo.craft.rotation.z, -ufo.vx * 0.045, frameDt * 5);
            ufo.craft.rotation.x = THREE.MathUtils.lerp(ufo.craft.rotation.x, ufo.vz * 0.045, frameDt * 5);
            ufo.spinnerRing.rotation.y += frameDt * 3.2;

            const pulse = 0.5 + 0.5 * Math.sin(this.ufoTime * 3.5 + ufo.phase);
            ufo.beamOuter.material.opacity = 0.12 + pulse * 0.08;
            ufo.beamInner.material.opacity = 0.18 + pulse * 0.14;
            ufo.groundHalo.rotation.z += frameDt * 1.5;
            const wave = (this.ufoTime * 0.85 + ufo.phase) % 1;
            ufo.groundPulse.scale.setScalar(0.35 + wave * 0.72);
            ufo.groundPulse.material.opacity = (1 - wave) * 0.35;
        }
    }

    onStepItemPhysics(i, dt, x, y, z, vx, vy, vz, r) {
        for (let u = 0; u < this.ufos.length; u++) {
            const ufo = this.ufos[u];
            const dx = ufo.x - x;
            const dz = ufo.z - z;
            const dSq = dx * dx + dz * dz;
            const maxPullY = ufo.craftY * 0.9;

            if (dSq < ufo.radius * ufo.radius && y < ufo.craftY + 0.4) {
                const dist = Math.sqrt(dSq) || 0.001;
                const nxToUfo = dx / dist;
                const nzToUfo = dz / dist;

                if (y + r >= maxPullY || this.ejectCooldown[i] > 0) {
                    const ufoSpeed = Math.hypot(ufo.vx, ufo.vz);
                    let backX = -nxToUfo;
                    let backZ = -nzToUfo;
                    if (ufoSpeed > 0.35) {
                        backX = -ufo.vx / ufoSpeed;
                        backZ = -ufo.vz / ufoSpeed;
                    }

                    if (y + r >= maxPullY) {
                        y = Math.min(y, maxPullY - r);
                        this.ejectCooldown[i] = 0.45;
                        vx = backX * 14.5 + (-nxToUfo) * 4.5;
                        vz = backZ * 14.5 + (-nzToUfo) * 4.5;
                        vy = Math.min(vy, -2.5);
                    } else {
                        vx += backX * 26 * dt;
                        vz += backZ * 26 * dt;
                        vy -= 14 * dt;
                    }
                } else {
                    const factor = 1 - dist / ufo.radius;
                    vy += (28 + factor * 24) * dt;
                    vx += (nxToUfo * 14 * factor + (-nzToUfo) * 7) * dt;
                    vz += (nzToUfo * 14 * factor + (nxToUfo) * 7) * dt;
                }
            }
        }

        for (let k = 0; k < this.rocks.length; k++) {
            const rock = this.rocks[k];
            if (y - r >= rock.height) continue;

            const dx = x - rock.x;
            const dz = z - rock.z;
            const minDist = rock.radius + r;
            const dSq = dx * dx + dz * dz;

            if (dSq < minDist * minDist) {
                const dist = Math.sqrt(dSq) || 0.001;
                const nx = dSq > 0.0001 ? dx / dist : 1;
                const nz = dSq > 0.0001 ? dz / dist : 0;

                x = rock.x + nx * minDist;
                z = rock.z + nz * minDist;

                const vn = vx * nx + vz * nz;
                if (vn < 0) {
                    vx -= 1.45 * vn * nx;
                    vz -= 1.45 * vn * nz;
                }
                vx += nx * 1.5 * dt;
                vz += nz * 1.5 * dt;
            }
        }

        return { x, y, z, vx, vy, vz };
    }

    onPlanetPhysicsPostStep(dt, playerState) {
        const pRad = playerState.bodyRadius || 1.45;
        for (let k = 0; k < this.rocks.length; k++) {
            const rock = this.rocks[k];
            const dx = playerState.pos.x - rock.x;
            const dz = playerState.pos.z - rock.z;
            const minDist = rock.radius + pRad;
            const dSq = dx * dx + dz * dz;

            if (dSq < minDist * minDist) {
                const dist = Math.sqrt(dSq) || 0.001;
                const nx = dSq > 0.0001 ? dx / dist : 1;
                const nz = dSq > 0.0001 ? dz / dist : 0;

                playerState.pos.x = rock.x + nx * minDist;
                playerState.pos.z = rock.z + nz * minDist;

                const vn = playerState.vel.x * nx + playerState.vel.z * nz;
                if (vn < 0) {
                    playerState.vel.x -= 1.15 * vn * nx;
                    playerState.vel.z -= 1.15 * vn * nz;
                }
            }
        }
    }
}