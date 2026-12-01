export class InputController {
    constructor(isMobileDevice) {
        this.isMobileDevice = isMobileDevice;
        this.keys = {};
        this.activePointerId = null;
        this.pointerStart = { x: 0, y: 0 };
        this.stickVec = { x: 0, y: 0 };
        this.maxJoystickRadius = 34;

        this.joystickBase = document.getElementById('joystick-base');
        this.joystickKnob = document.getElementById('joystick-knob');

        this.bindEvents();
    }

    resetJoystick() {
        this.activePointerId = null;
        this.stickVec.x = 0;
        this.stickVec.y = 0;
        this.joystickBase.classList.add('hidden');
        this.joystickKnob.style.transform = 'translate(0px, 0px)';
    }

    bindEvents() {
        window.addEventListener('keydown', (e) => { this.keys[e.code] = true; });
        window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

        window.addEventListener('pointerdown', (e) => {
            if (e.target.closest('button') || e.target.closest('#devtools-panel') || this.activePointerId !== null) return;
            this.activePointerId = e.pointerId;
            this.pointerStart = { x: e.clientX, y: e.clientY };
            this.stickVec.x = 0;
            this.stickVec.y = 0;

            if (this.isMobileDevice && e.pointerType === 'touch') {
                this.joystickBase.style.left = `${e.clientX}px`;
                this.joystickBase.style.top = `${e.clientY}px`;
                this.joystickKnob.style.transform = 'translate(0px, 0px)';
                this.joystickBase.classList.remove('hidden');
            }
        });

        window.addEventListener('pointermove', (e) => {
            if (e.pointerId !== this.activePointerId) return;
            const dx = e.clientX - this.pointerStart.x;
            const dy = e.clientY - this.pointerStart.y;
            const dist = Math.hypot(dx, dy);

            if (dist < 6) {
                this.stickVec.x = 0;
                this.stickVec.y = 0;
                if (this.isMobileDevice && e.pointerType === 'touch') {
                    this.joystickKnob.style.transform = 'translate(0px, 0px)';
                }
                return;
            }

            const clampedDist = Math.min(dist, this.maxJoystickRadius);
            const nx = dx / dist;
            const ny = dy / dist;
            const strength = clampedDist / this.maxJoystickRadius;

            this.stickVec.x = nx * strength;
            this.stickVec.y = ny * strength;

            if (this.isMobileDevice && e.pointerType === 'touch') {
                this.joystickKnob.style.transform = `translate(${nx * clampedDist}px, ${ny * clampedDist}px)`;
            }
        });

        window.addEventListener('pointerup', (e) => {
            if (e.pointerId === this.activePointerId) this.resetJoystick();
        });

        window.addEventListener('pointercancel', (e) => {
            if (e.pointerId === this.activePointerId) this.resetJoystick();
        });
    }

    getMovementVector() {
        let inputX = 0;
        let inputZ = 0;
        if (this.keys['KeyW'] || this.keys['ArrowUp']) inputZ -= 1;
        if (this.keys['KeyS'] || this.keys['ArrowDown']) inputZ += 1;
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) inputX -= 1;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) inputX += 1;

        if (inputX === 0 && inputZ === 0 && (this.stickVec.x !== 0 || this.stickVec.y !== 0)) {
            inputX = this.stickVec.x;
            inputZ = this.stickVec.y;
        }

        return { inputX, inputZ };
    }
}
