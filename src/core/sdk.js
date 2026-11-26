class CrazyGamesManager {
    constructor() {
        this.initialized = false;
        this.isMuted = false;
    }

    async init() {
        if (window.CrazyGames && window.CrazyGames.SDK) {
            try {
                await window.CrazyGames.SDK.init();
                this.initialized = true;
                this.isMuted = window.CrazyGames.SDK.game.settings.muteAudio;
                window.CrazyGames.SDK.game.addSettingsChangeListener((settings) => {
                    this.isMuted = settings.muteAudio;
                });
            } catch (e) {
                console.warn('CG SDK local/disabled:', e);
            }
        }
    }

    loadingStop() {
        if (this.initialized) window.CrazyGames.SDK.game.loadingStop();
    }

    gameplayStart() {
        if (this.initialized) window.CrazyGames.SDK.game.gameplayStart();
    }

    gameplayStop() {
        if (this.initialized) window.CrazyGames.SDK.game.gameplayStop();
    }

    setContext(contextObj) {
        if (this.initialized) window.CrazyGames.SDK.game.setGameContext(contextObj);
    }

    saveData(key, value) {
        const serialized = JSON.stringify(value);
        try {
            if (this.initialized && window.CrazyGames?.SDK?.data) {
                window.CrazyGames.SDK.data.setItem(key, serialized);
            } else {
                localStorage.setItem(key, serialized);
            }
        } catch (e) {
            console.warn('Save error:', e);
        }
    }

    loadData(key, fallback) {
        try {
            let raw = null;
            if (this.initialized && window.CrazyGames?.SDK?.data) {
                raw = window.CrazyGames.SDK.data.getItem(key);
            } else {
                raw = localStorage.getItem(key);
            }
            if (!raw) return fallback;
            return JSON.parse(raw);
        } catch {
            return fallback;
        }
    }

    clearData(keys = []) {
        try {
            if (this.initialized && window.CrazyGames?.SDK?.data) {
                window.CrazyGames.SDK.data.clear();
            } else {
                for (const k of keys) localStorage.removeItem(k);
            }
        } catch (e) {
            console.warn('Clear error:', e);
        }
    }
}

export const sdk = new CrazyGamesManager();