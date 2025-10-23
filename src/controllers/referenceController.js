// src/controllers/referenceController.js
const { Reference, Settings, Category } = require('../models');

exports.index = async (req, res) => {
    try {
        // Referansları çek
        const references = await Reference.findAll({
            where: {
                is_active: true,
                visible: true
            },
            order: [['order', 'ASC'], ['createdAt', 'DESC']]
        });

        // Kategorileri çek (sidebar için)
        const categories = await Category.findAll({
            where: {
                visible: 1,
                parent_id: null
            },
            include: [{
                model: Category,
                as: 'children',
                where: { visible: 1 },
                required: false
            }],
            order: [
                ['name', 'ASC'],
                [{ model: Category, as: 'children' }, 'name', 'ASC']
            ]
        });

        // Settings
        const settingsData = await Settings.findAll();
        const settings = {};
        settingsData.forEach(s => {
            settings[s.key] = s.value;
        });

        res.render('pages/references', {
            layout: 'pages/partials/layout',  // ✅ Layout kullan
            pageTitle: 'Referanslarımız',     // ✅ Sayfa başlığı
            title: settings.site_name || 'RSAKA',
            references,
            categories,
            settings,
            currentCategory: null  // ✅ Sidebar için
        });

    } catch (error) {
        console.error('Referanslar yüklenirken hata:', error);
        res.status(500).render('pages/error', {
            title: 'Hata',
            message: 'Referanslar yüklenirken bir hata oluştu'
        });
    }
};