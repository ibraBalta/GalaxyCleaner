import * as THREE from 'three';

export function makeLabelSprite(text, color = '#ffffff', width = 512, height = 128) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = color;
    ctx.font = 'bold 36px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, width / 2, height / 2);
    return new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true }));
}

export function drawCardLabel(sprite, topText, bottomText, borderColor, bottomColor, titleSize = 30, subSize = 32) {
    const canvas = sprite.material.map.image;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = 'rgba(10, 15, 30, 0.88)';
    ctx.beginPath();
    ctx.roundRect(20, 8, canvas.width - 40, canvas.height - 16, 18);
    ctx.fill();

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${titleSize}px Segoe UI, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(topText, canvas.width / 2, Math.round(canvas.height * 0.37));

    ctx.fillStyle = bottomColor;
    ctx.font = `bold ${subSize}px Segoe UI, sans-serif`;
    ctx.fillText(bottomText, canvas.width / 2, Math.round(canvas.height * 0.73));

    sprite.material.map.needsUpdate = true;
}

export function createPadStation({ x, z, radius, accent, labelY = 3.85, labelScale = [6.2, 1.55] }) {
    const group = new THREE.Group();
    group.position.set(x, 0.08, z);

    const disk = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius + 0.2, 0.16, 40),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.3 })
    );
    disk.position.y = 0.08;
    group.add(disk);

    const rim = new THREE.Mesh(
        new THREE.RingGeometry(radius - 0.12, radius + 0.04, 40),
        new THREE.MeshBasicMaterial({ color: accent, side: THREE.DoubleSide })
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.17;
    group.add(rim);

    const progressArc = new THREE.Mesh(
        new THREE.RingGeometry(radius - 0.45, radius - 0.14, 40, 1, 0, 0.01),
        new THREE.MeshBasicMaterial({ color: 0x2ecc71, side: THREE.DoubleSide })
    );
    progressArc.rotation.x = -Math.PI / 2;
    progressArc.position.y = 0.18;
    progressArc.visible = false;
    group.add(progressArc);

    const labelSprite = makeLabelSprite('', '#ffffff', 512, 128);
    labelSprite.position.set(0, labelY, 0);
    labelSprite.scale.set(labelScale[0], labelScale[1], 1);
    group.add(labelSprite);

    return { group, progressArc, labelSprite };
}

export function createSpeedProp() {
    const group = new THREE.Group();
    const s = new THREE.Shape();
    s.moveTo(0.15, 1.15); s.lineTo(-0.5, 0.05); s.lineTo(-0.05, 0.05);
    s.lineTo(-0.22, -1.05); s.lineTo(0.5, 0.1); s.lineTo(0.05, 0.1); s.closePath();

    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2 });
    geo.center();
    const bolt = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.85, metalness: 0.35, roughness: 0.2 }));
    bolt.position.y = 0.9;
    group.add(bolt);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.06, 10, 32), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.35;
    group.add(halo);
    return group;
}

export function createToolProp(toolId) {
    const group = new THREE.Group();

    if (toolId === 'double_sword') {
        const hiltMat = new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            metalness: 0.8,
            roughness: 0.25
        });
        const guardMat = new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            emissive: 0xca8a04,
            emissiveIntensity: 0.45,
            metalness: 0.65,
            roughness: 0.25
        });
        const bladeMat = new THREE.MeshStandardMaterial({
            color: 0x6ee7b7,
            emissive: 0x10b981,
            emissiveIntensity: 1.05,
            metalness: 0.3,
            roughness: 0.16
        });

        for (const side of [-1, 1]) {
            const sword = new THREE.Group();
            sword.position.set(side * 0.1, 1.05, side * 0.06);
            sword.rotation.z = side * -0.42;

            const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), guardMat);
            pommel.position.y = -0.78;
            sword.add(pommel);

            const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.42, 12), hiltMat);
            grip.position.y = -0.54;
            sword.add(grip);

            const guard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.16), guardMat);
            guard.position.y = -0.32;
            sword.add(guard);

            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.25, 0.06), bladeMat);
            blade.position.y = 0.34;
            sword.add(blade);

            const tip = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.32, 4), bladeMat);
            tip.rotation.y = Math.PI / 4;
            tip.position.y = 1.12;
            sword.add(tip);

            group.add(sword);
        }
        return group;
    }

    if (toolId === 'bazooka') {
        const tubeMat = new THREE.MeshStandardMaterial({
            color: 0x334155,
            metalness: 0.72,
            roughness: 0.28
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

        const launcher = new THREE.Group();
        launcher.position.set(0, 0.95, 0);

        const barrel = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.24, 1.85, 18),
            tubeMat
        );
        barrel.rotation.x = Math.PI / 2;
        launcher.add(barrel);

        const frontBell = new THREE.Mesh(
            new THREE.CylinderGeometry(0.31, 0.25, 0.28, 18),
            bandMat
        );
        frontBell.rotation.x = Math.PI / 2;
        frontBell.position.z = -0.92;
        launcher.add(frontBell);

        const rearBell = new THREE.Mesh(
            new THREE.CylinderGeometry(0.23, 0.3, 0.24, 18),
            bandMat
        );
        rearBell.rotation.x = Math.PI / 2;
        rearBell.position.z = 0.92;
        launcher.add(rearBell);

        const warhead = new THREE.Mesh(
            new THREE.ConeGeometry(0.17, 0.36, 16),
            warheadMat
        );
        warhead.rotation.x = -Math.PI / 2;
        warhead.position.z = -1.05;
        launcher.add(warhead);

        const sight = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.18, 0.36),
            bandMat
        );
        sight.position.set(0.26, 0.18, -0.05);
        launcher.add(sight);

        group.add(launcher);
        return group;
    }

    if (toolId === 'twin_fork') {
        const forkMat = new THREE.MeshStandardMaterial({
            color: 0x64748b,
            emissive: 0x334155,
            emissiveIntensity: 0.45,
            metalness: 0.7,
            roughness: 0.25
        });
        const tipMat = new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            emissive: 0xeab308,
            emissiveIntensity: 0.9,
            metalness: 0.35,
            roughness: 0.2
        });

        const baseBar = new THREE.Mesh(
            new THREE.BoxGeometry(0.9, 0.34, 0.32),
            forkMat
        );
        baseBar.position.set(0, 0.85, 0.35);
        group.add(baseBar);

        for (const side of [-1, 1]) {
            const arm = new THREE.Mesh(
                new THREE.BoxGeometry(1.15, 0.32, 0.3),
                forkMat
            );
            arm.position.set(side * 0.92, 0.85, 0.15);
            arm.rotation.y = side * -0.28;
            group.add(arm);

            const outerTip = new THREE.Mesh(
                new THREE.BoxGeometry(0.46, 0.38, 0.42),
                tipMat
            );
            outerTip.position.set(side * 1.58, 0.85, -0.06);
            outerTip.rotation.y = side * -0.28;
            group.add(outerTip);
        }
        return group;
    }

    const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.55, 0.6, 16),
        new THREE.MeshStandardMaterial({
            color: 0xf8fafc,
            emissive: 0x94a3b8,
            emissiveIntensity: 0.75,
            metalness: 0.25,
            roughness: 0.2
        })
    );
    hub.position.y = 0.85;
    group.add(hub);

    if (toolId === 'basic_vac') {
        const nozzle = new THREE.Mesh(
            new THREE.BoxGeometry(0.75, 0.38, 0.8),
            new THREE.MeshStandardMaterial({
                color: 0xbae6fd,
                emissive: 0x38bdf8,
                emissiveIntensity: 1.15,
                metalness: 0.2,
                roughness: 0.18
            })
        );
        nozzle.position.set(0, 0.85, -0.65);
        group.add(nozzle);
    } else {
        const armMat = new THREE.MeshStandardMaterial({
            color: 0xf5d0fe,
            emissive: 0xe879f9,
            emissiveIntensity: 1.15,
            metalness: 0.2,
            roughness: 0.18
        });
        for (const [dx, dz] of [[0, -0.75], [0, 0.75], [-0.75, 0], [0.75, 0]]) {
            const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.65), armMat);
            arm.position.set(dx, 0.85, dz);
            if (dx !== 0) arm.rotation.y = Math.PI / 2;
            group.add(arm);
        }
    }
    return group;
}

export function createUpgradeArrowProp(accentColor) {
    const s = new THREE.Shape();
    s.moveTo(0, 0.85); s.lineTo(-0.55, 0.15); s.lineTo(-0.22, 0.15);
    s.lineTo(-0.22, -0.75); s.lineTo(0.22, -0.75); s.lineTo(0.22, 0.15); s.lineTo(0.55, 0.15); s.closePath();

    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 });
    geo.center();
    const arrow = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 0.55, metalness: 0.45, roughness: 0.25 }));
    arrow.position.y = 1.25;
    return arrow;
}