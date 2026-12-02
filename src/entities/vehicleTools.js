import * as THREE from 'three';

export function buildVehicleToolVisuals(toolVisualGroup, equippedTool, skin, pushWidthScale, pushLengthScale) {
    toolVisualGroup.clear();
    toolVisualGroup.userData.doubleSword = null;
    toolVisualGroup.userData.bazooka = null;
    if (toolVisualGroup.parent) {
        toolVisualGroup.parent.userData.doubleSword = null;
        toolVisualGroup.parent.userData.bazooka = null;
    }

    const nozzleMat = new THREE.MeshStandardMaterial({
        color: skin.accentColor,
        metalness: 0.65,
        roughness: 0.28
    });

    const glowMat = new THREE.MeshBasicMaterial({
        color: 0xa855f7
    });

    if (equippedTool === '4way_suction') {
        const frontArm = new THREE.Mesh(
            new THREE.BoxGeometry(0.36, 0.24, 0.62),
            nozzleMat
        );
        frontArm.position.set(0, 0.56, -0.82);
        frontArm.castShadow = true;
        toolVisualGroup.add(frontArm);

        const directions = [
            { x: 0, z: -1.32, rotY: 0 },
            { x: 0, z: 1.32, rotY: Math.PI },
            { x: -1.32, z: 0, rotY: Math.PI / 2 },
            { x: 1.32, z: 0, rotY: -Math.PI / 2 }
        ];

        for (const dir of directions) {
            const nozzle = new THREE.Mesh(
                new THREE.BoxGeometry(1.35, 0.46, 0.95),
                nozzleMat
            );
            nozzle.position.set(dir.x, 0.62, dir.z);
            nozzle.rotation.y = dir.rotY;
            nozzle.castShadow = true;
            toolVisualGroup.add(nozzle);

            const tip = new THREE.Mesh(
                new THREE.BoxGeometry(1.15, 0.12, 0.12),
                glowMat
            );
            tip.position.set(dir.x * 1.34, 0.62, dir.z * 1.34);
            tip.rotation.y = dir.rotY;
            toolVisualGroup.add(tip);
        }
        return null;
    }

    if (equippedTool === 'twin_fork') {
        const forkGroup = new THREE.Group();
        forkGroup.position.set(0, 0.44, -1.05);

        const forkMat = new THREE.MeshStandardMaterial({
            color: 0x64748b,
            emissive: 0x334155,
            emissiveIntensity: 0.35,
            metalness: 0.7,
            roughness: 0.25
        });
        const tipMat = new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            emissive: 0xeab308,
            emissiveIntensity: 0.85,
            metalness: 0.35,
            roughness: 0.2
        });

        const mountArm = new THREE.Mesh(
            new THREE.BoxGeometry(0.34, 0.24, 0.55),
            forkMat
        );
        mountArm.position.set(0, 0.06, 0.12);
        mountArm.castShadow = true;
        forkGroup.add(mountArm);

        const baseBar = new THREE.Mesh(
            new THREE.BoxGeometry(0.9, 0.34, 0.32),
            forkMat
        );
        baseBar.position.set(0, 0, -0.25);
        baseBar.castShadow = true;
        forkGroup.add(baseBar);

        for (const side of [-1, 1]) {
            const arm = new THREE.Mesh(
                new THREE.BoxGeometry(1.15, 0.32, 0.3),
                forkMat
            );
            arm.position.set(side * 0.92, 0, -0.45);
            arm.rotation.y = side * -0.28;
            arm.castShadow = true;
            forkGroup.add(arm);

            const outerTip = new THREE.Mesh(
                new THREE.BoxGeometry(0.46, 0.38, 0.42),
                tipMat
            );
            outerTip.position.set(side * 1.58, 0, -0.66);
            outerTip.rotation.y = side * -0.28;
            outerTip.castShadow = true;
            forkGroup.add(outerTip);
        }

        forkGroup.scale.set(
            pushWidthScale,
            1 + (pushWidthScale - 1) * 0.2,
            pushLengthScale
        );
        toolVisualGroup.add(forkGroup);
        return forkGroup;
    }

    if (equippedTool === 'double_sword') {
        const bracketMat = new THREE.MeshStandardMaterial({
            color: 0x334155,
            metalness: 0.78,
            roughness: 0.25
        });
        const guardMat = new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            emissive: 0xca8a04,
            emissiveIntensity: 0.4,
            metalness: 0.65,
            roughness: 0.25
        });
        const bladeMat = new THREE.MeshStandardMaterial({
            color: 0x6ee7b7,
            emissive: 0x10b981,
            emissiveIntensity: 0.95,
            metalness: 0.32,
            roughness: 0.16
        });

        const pivots = {};
        const slashDiscs = {};

        for (const [key, side] of [['left', -1], ['right', 1]]) {
            const bracket = new THREE.Mesh(
                new THREE.BoxGeometry(0.28, 0.16, 0.24),
                bracketMat
            );
            bracket.position.set(side * 0.66, 0.78, -0.05);
            bracket.castShadow = true;
            toolVisualGroup.add(bracket);

            const pivot = new THREE.Group();
            pivot.position.set(side * 0.8, 0.78, -0.05);

            const hub = new THREE.Mesh(
                new THREE.CylinderGeometry(0.14, 0.14, 0.16, 14),
                bracketMat
            );
            hub.rotation.z = Math.PI / 2;
            hub.castShadow = true;
            pivot.add(hub);

            const guard = new THREE.Mesh(
                new THREE.BoxGeometry(0.12, 0.34, 0.16),
                guardMat
            );
            guard.castShadow = true;
            pivot.add(guard);

            const frontBlade = new THREE.Mesh(
                new THREE.BoxGeometry(0.05, 0.18, 1.05),
                bladeMat
            );
            frontBlade.position.set(0, 0, -0.58);
            frontBlade.castShadow = true;
            pivot.add(frontBlade);

            const frontTip = new THREE.Mesh(
                new THREE.ConeGeometry(0.11, 0.28, 4),
                bladeMat
            );
            frontTip.rotation.x = -Math.PI / 2;
            frontTip.rotation.z = Math.PI / 4;
            frontTip.position.set(0, 0, -1.24);
            pivot.add(frontTip);

            const rearBlade = new THREE.Mesh(
                new THREE.BoxGeometry(0.05, 0.15, 0.65),
                bladeMat
            );
            rearBlade.position.set(0, 0, 0.38);
            rearBlade.castShadow = true;
            pivot.add(rearBlade);

            const rearTip = new THREE.Mesh(
                new THREE.ConeGeometry(0.09, 0.22, 4),
                bladeMat
            );
            rearTip.rotation.x = Math.PI / 2;
            rearTip.rotation.z = Math.PI / 4;
            rearTip.position.set(0, 0, 0.81);
            pivot.add(rearTip);

            const slashMat = new THREE.MeshBasicMaterial({
                color: 0x34d399,
                transparent: true,
                opacity: 0,
                side: THREE.DoubleSide,
                depthWrite: false
            });
            const slashDisc = new THREE.Mesh(
                new THREE.RingGeometry(0.68, 1.28, 28),
                slashMat
            );
            slashDisc.rotation.y = Math.PI / 2;
            slashDisc.visible = false;
            pivot.add(slashDisc);

            toolVisualGroup.add(pivot);
            pivots[key] = pivot;
            slashDiscs[key] = slashDisc;
        }

        const swordController = {
            leftPivot: pivots.left,
            rightPivot: pivots.right,
            leftSlashDisc: slashDiscs.left,
            rightSlashDisc: slashDiscs.right,
            spinAngle: 0,
            spinSpeed: 0
        };
        toolVisualGroup.userData.doubleSword = swordController;
        if (toolVisualGroup.parent) {
            toolVisualGroup.parent.userData.doubleSword = swordController;
        }
        return null;
    }

    if (equippedTool === 'bazooka') {
        const bazookaGroup = new THREE.Group();
        bazookaGroup.position.set(0.72, 0.78, -0.15);

        const tubeMat = new THREE.MeshStandardMaterial({
            color: 0x334155,
            metalness: 0.72,
            roughness: 0.28
        });
        const bracketMat = new THREE.MeshStandardMaterial({
            color: 0x475569,
            metalness: 0.78,
            roughness: 0.25
        });
        const bandMat = new THREE.MeshStandardMaterial({
            color: 0xef4444,
            emissive: 0x991b1b,
            emissiveIntensity: 0.55,
            metalness: 0.45,
            roughness: 0.3
        });
        const warheadMat = new THREE.MeshBasicMaterial({
            color: 0xf97316
        });

        for (const zOff of [-0.52, 0.32]) {
            const strut = new THREE.Mesh(
                new THREE.BoxGeometry(0.46, 0.14, 0.16),
                bracketMat
            );
            strut.position.set(-0.26, -0.06, zOff);
            strut.castShadow = true;
            bazookaGroup.add(strut);

            const collar = new THREE.Mesh(
                new THREE.CylinderGeometry(0.25, 0.25, 0.14, 16),
                bracketMat
            );
            collar.rotation.x = Math.PI / 2;
            collar.position.set(0, 0, zOff);
            collar.castShadow = true;
            bazookaGroup.add(collar);
        }

        // Sous-groupe mobile du canon pour l'animation de recul au tir
        const recoilBarrelGroup = new THREE.Group();

        const barrel = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.22, 1.9, 18),
            tubeMat
        );
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0, -0.18);
        barrel.castShadow = true;
        recoilBarrelGroup.add(barrel);

        const frontBell = new THREE.Mesh(
            new THREE.CylinderGeometry(0.29, 0.23, 0.28, 18),
            bandMat
        );
        frontBell.rotation.x = Math.PI / 2;
        frontBell.position.set(0, 0, -1.1);
        frontBell.castShadow = true;
        recoilBarrelGroup.add(frontBell);

        const rearBell = new THREE.Mesh(
            new THREE.CylinderGeometry(0.21, 0.27, 0.24, 18),
            bandMat
        );
        rearBell.rotation.x = Math.PI / 2;
        rearBell.position.set(0, 0, 0.74);
        rearBell.castShadow = true;
        recoilBarrelGroup.add(rearBell);

        const warhead = new THREE.Mesh(
            new THREE.ConeGeometry(0.16, 0.34, 16),
            warheadMat
        );
        warhead.rotation.x = -Math.PI / 2;
        warhead.position.set(0, 0, -1.24);
        recoilBarrelGroup.add(warhead);

        const sight = new THREE.Mesh(
            new THREE.BoxGeometry(0.12, 0.16, 0.34),
            bandMat
        );
        sight.position.set(0.14, 0.23, -0.25);
        sight.castShadow = true;
        recoilBarrelGroup.add(sight);

        bazookaGroup.add(recoilBarrelGroup);
        toolVisualGroup.add(bazookaGroup);

        const bazookaController = {
            barrelGroup: recoilBarrelGroup,
            recoilOffset: 0
        };
        toolVisualGroup.userData.bazooka = bazookaController;
        if (toolVisualGroup.parent) {
            toolVisualGroup.parent.userData.bazooka = bazookaController;
        }
        return null;
    }

    const frontArm = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.24, 0.6),
        nozzleMat
    );
    frontArm.position.set(0, 0.56, -0.78);
    frontArm.castShadow = true;
    toolVisualGroup.add(frontArm);

    const frontNozzle = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.48, 1.15),
        nozzleMat
    );
    frontNozzle.position.set(0, 0.62, -1.24);
    frontNozzle.castShadow = true;
    toolVisualGroup.add(frontNozzle);
    return null;
}