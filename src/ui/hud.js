import { SAVE_KEYS } from '../config/saveKeys.js';
import { sdk } from '../core/sdk.js';

function formatStat(val) {
    return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

export class HudController {
    constructor() {
        this.elMoney = document.getElementById('money');
        this.elCargo = document.getElementById('cargo');
        this.elMaxCargo = document.getElementById('max-cargo');
        this.elStatSpeed = document.getElementById('stat-speed');
        this.elStatCap = document.getElementById('stat-cap');
        this.elRemaining = document.getElementById('remaining');
        this.elCargoBox = document.getElementById('cargo-box');
        this.elRemainingBox = document.getElementById('remaining-box');
        this.elZoneTitle = document.getElementById('zone-title');
        this.btnHub = document.getElementById('btn-hub');
        this.hint = document.getElementById('controls-hint');

        this.clearBanner = document.createElement('div');
        this.clearBanner.className = 'clear-banner';
        document.body.appendChild(this.clearBanner);
        this.clearBannerTimeout = null;
    }

    onExitToHub(callback) {
        this.btnHub.addEventListener('click', callback);
    }

    setHint(text) {
        this.hint.textContent = text;
    }

    showClearBanner(title, subtitle) {
        this.clearBanner.innerHTML = `<div>${title}</div><div class="clear-banner-subtitle">${subtitle}</div>`;
        this.clearBanner.style.opacity = '1';
        this.clearBanner.style.transform = 'translate(-50%, -50%) scale(1)';
        clearTimeout(this.clearBannerTimeout);
        this.clearBannerTimeout = setTimeout(() => {
            this.clearBanner.style.opacity = '0';
            this.clearBanner.style.transform = 'translate(-50%, -50%) scale(0.85)';
        }, 4000);
    }

    setModeUI(mode, hintText) {
        if (mode === 'hub') {
            this.elZoneTitle.textContent = 'SPACE HUB';
            this.elCargoBox.classList.add('hidden');
            this.elRemainingBox.classList.add('hidden');
            this.btnHub.classList.add('hidden');
        } else {
            this.elZoneTitle.textContent = mode.toUpperCase();
            this.elCargoBox.classList.remove('hidden');
            this.elRemainingBox.classList.remove('hidden');
            this.btnHub.classList.remove('hidden');
        }
        this.setHint(hintText);
    }

    update(playerState, activePlanetScene, saveMoney = false) {
        const isFork = playerState.equippedTool === 'twin_fork';
        const capValue = isFork ? 0 : playerState.maxCargo;
        this.elMoney.textContent = playerState.money;
        this.elCargo.textContent = playerState.cargo;
        this.elMaxCargo.textContent = capValue;
        this.elStatSpeed.textContent = formatStat(playerState.speed);
        this.elStatCap.textContent = capValue;
        if (activePlanetScene) {
            this.elRemaining.textContent = activePlanetScene.remaining;
        }
        if (saveMoney) {
            sdk.saveData(SAVE_KEYS.MONEY, playerState.money);
        }
    }
}
