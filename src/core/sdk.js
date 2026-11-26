class CrazyGamesManager {
    constructor() {
        this.initialized = false;
        this.isMuted = false;
        this.systemInfo = null;
        this.settingsListeners = new Set();
    }

    async init() {
        if (window.CrazyGames && window.CrazyGames.SDK) {
            try {
                await window.CrazyGames.SDK.init();
                const env = window.CrazyGames.SDK.environment;
                if (env === 'disabled') {
                    return;
                }
                this.initialized = true;
                this.isMuted = Boolean(window.CrazyGames.SDK.game?.settings?.muteAudio);
                this.systemInfo = window.CrazyGames.SDK.user?.systemInfo || null;
                window.CrazyGames.SDK.game?.addSettingsChangeListener?.((settings) => {
                    this.isMuted = Boolean(settings.muteAudio);
                    for (const listener of this.settingsListeners) {
                        listener(settings);
                    }
                });
            } catch (e) {
                console.warn('CrazyGames SDK init error:', e);
            }
        }
    }

    isMobileOrTablet() {
        const deviceType = this.systemInfo?.deviceType || window.CrazyGames?.SDK?.user?.systemInfo?.deviceType;
        if (deviceType) {
            return deviceType === 'mobile' || deviceType === 'tablet';
        }
        return false;
    }

    onSettingsChange(callback) {
        this.settingsListeners.add(callback);
        return () => this.settingsListeners.delete(callback);
    }

    loadingStart() {
        if (this.initialized) {
            try {
                window.CrazyGames.SDK.game.loadingStart();
            } catch (e) {
                console.warn('loadingStart error:', e);
            }
        }
    }

    loadingStop() {
        if (this.initialized) {
            try {
                window.CrazyGames.SDK.game.loadingStop();
            } catch (e) {
                console.warn('loadingStop error:', e);
            }
        }
    }

    gameplayStart() {
        if (this.initialized) {
            try {
                window.CrazyGames.SDK.game.gameplayStart();
            } catch (e) {
                console.warn('gameplayStart error:', e);
            }
        }
    }

    gameplayStop() {
        if (this.initialized) {
            try {
                window.CrazyGames.SDK.game.gameplayStop();
            } catch (e) {
                console.warn('gameplayStop error:', e);
            }
        }
    }

    setContext(contextObj) {
        if (this.initialized) {
            try {
                window.CrazyGames.SDK.game.setGameContext(contextObj);
            } catch (e) {
                console.warn('setGameContext error:', e);
            }
        }
    }

    clearContext() {
        if (this.initialized) {
            try {
                window.CrazyGames.SDK.game.clearGameContext();
            } catch (e) {
                console.warn('clearGameContext error:', e);
            }
        }
    }

    saveData(key, value) {
        if (!this.initialized || !window.CrazyGames?.SDK?.data) return;
        try {
            const serialized = JSON.stringify(value);
            window.CrazyGames.SDK.data.setItem(key, serialized);
        } catch (e) {
            console.warn('Save error:', e);
        }
    }

    loadData(key, fallback) {
        if (!this.initialized || !window.CrazyGames?.SDK?.data) return fallback;
        try {
            const raw = window.CrazyGames.SDK.data.getItem(key);
            if (raw === null || raw === undefined) return fallback;
            return JSON.parse(raw);
        } catch {
            return fallback;
        }
    }

    clearData(keys) {
        if (!this.initialized || !window.CrazyGames?.SDK?.data) return;
        try {
            if (Array.isArray(keys)) {
                for (const key of keys) {
                    window.CrazyGames.SDK.data.removeItem?.(key);
                }
            } else {
                window.CrazyGames.SDK.data.clear();
            }
        } catch (e) {
            console.warn('Clear error:', e);
        }
    }
}

export const sdk = new CrazyGamesManager();