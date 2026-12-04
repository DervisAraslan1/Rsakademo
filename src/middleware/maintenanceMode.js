// src/middleware/maintenanceMode.js
const { getSettings } = require('../utils/settings');

const STATIC_PREFIXES = ['/uploads', '/css', '/js', '/images'];

const maintenanceMode = async (req, res, next) => {
    try {
        // Admin ve statik dosyalar bakım modundan etkilenmez
        if (req.path.startsWith('/admin') || STATIC_PREFIXES.some(p => req.path.startsWith(p))) {
            return next();
        }

        const settings = await getSettings();
        const value = settings.maintenance_mode;
        const isMaintenanceMode = value === 'true' || value === '1';

        // Süper admin bakım modunda da siteyi görebilir
        if (!isMaintenanceMode || req.session?.admin?.role === 'super_admin') {
            return next();
        }

        return res.status(503).render('pages/maintenance', {
            title: 'Yapım Aşamasında',
            settings
        });
    } catch (error) {
        console.error('Maintenance mode check error:', error);
        next();
    }
};

module.exports = maintenanceMode;
