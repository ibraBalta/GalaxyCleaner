import * as THREE from 'three';

export function buildVehicleToolVisuals(toolVisualGroup, equippedTool, skin, pushWidthScale, pushLengthScale) {
    toolVisualGroup.clear();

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
