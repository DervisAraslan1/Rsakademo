// src/utils/settings.js - Site ayarlarını kısa süreli önbellekle okuma
// Önceden her sayfa isteğinde ayarlar tablosu 2-4 kez baştan okunuyordu.
const { Settings } = require('../models');

const TTL_MS = 30 * 1000;
let cache = null;
let cachedAt = 0;

// Tüm ayarlar { key: value } (ham metin değerleri, eski davranışla aynı)
const getSettings = async () => {
    if (!cache || Date.now() - cachedAt > TTL_MS) {
        const rows = await Settings.findAll();
        const map = {};
        // Yedekleme ayarları (bot anahtarı, Drive yetkisi) sayfalara hiç gitmesin
        rows.forEach(s => { if (!s.key.startsWith('backup_')) map[s.key] = s.value; });
        cache = map;
        cachedAt = Date.now();
    }
    return { ...cache };
};

const getSettingValue = async (key, fallback = null) => {
    const all = await getSettings();
    return all[key] !== undefined && all[key] !== null && all[key] !== '' ? all[key] : fallback;
};

// Ayar kaydedildiğinde çağrılır
const clearSettingsCache = () => { cache = null; };

module.exports = { getSettings, getSettingValue, clearSettingsCache };
