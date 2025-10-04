// src/middleware/maintenanceMode.js
const { Settings } = require('../models');

const maintenanceMode = async (req, res, next) => {
    try {
        // Admin sayfaları için kontrol yapma
        if (req.path.startsWith('/admin')) {
            return next();
        }

        // Static dosyalar için kontrol yapma
        if (req.path.startsWith('/uploads') || req.path.startsWith('/css') || req.path.startsWith('/js') || req.path.startsWith('/images')) {
            return next();
        }

        const maintenanceModeSetting = await Settings.getSetting('maintenance_mode', 'false');

        console.log('🔧 Maintenance Mode Check:', {
            path: req.path,
            maintenanceMode: maintenanceModeSetting,
            isAdmin: req.session?.admin?.role
        });

        // ✅ Boolean kontrolü - 'true', '1' veya true olabilir
        const isMaintenanceMode = maintenanceModeSetting === 'true' || maintenanceModeSetting === '1' || maintenanceModeSetting === true;

        if (isMaintenanceMode) {
            // Süper admin kontrolü
            if (req.session?.admin?.role === 'super_admin') {
                console.log('✅ Super admin - bypassing maintenance mode');
                return next();
            }

            console.log('⚠️ Maintenance mode active - showing maintenance page');

            const settingsData = await Settings.findAll();
            const settings = {};
            settingsData.forEach(s => {
                settings[s.key] = s.value;
            });

            return res.status(503).render('pages/maintenance', {
                title: 'Yapım Aşamasında',
                settings
            });
        }

        next();
    } catch (error) {
        console.error('Maintenance mode check error:', error);
        next();
    }
};

module.exports = maintenanceMode;