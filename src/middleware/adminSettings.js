// src/middleware/adminSettings.js
const { getSettings } = require('../utils/settings');

// Tüm admin görünümlerinde res.locals.settings olarak kullanılabilir
const loadAdminSettings = async (req, res, next) => {
    try {
        res.locals.settings = await getSettings();
    } catch (error) {
        console.error('Admin settings load error:', error);
        res.locals.settings = { site_name: 'MCC Exclusive' };
    }
    next();
};

module.exports = loadAdminSettings;
