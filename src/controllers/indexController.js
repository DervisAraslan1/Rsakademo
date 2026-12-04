// src/controllers/indexController.js - Ana sayfa controller
const { Product, Category, Settings, sequelize, Blog } = require('../models');
const { getSettings } = require('../utils/settings');
const { Op } = require('sequelize');

const indexController = {
    // Ana sayfa
    home: async (req, res) => {
        try {
            // ✅ Aylık ziyaret sayısını artır
            const monthlyVisits = await Settings.getSetting('monthly_visits', '0');
            await Settings.setSetting('monthly_visits', parseInt(monthlyVisits) + 1, 'number', 'Aylık ziyaret sayısı');

            // Aylık reset kontrolü
            const lastReset = await Settings.getSetting('last_visit_reset');
            const now = new Date();
            const resetDate = lastReset ? new Date(lastReset) : new Date();

            // Eğer ay değiştiyse monthly_visits'i sıfırla
            if (now.getMonth() !== resetDate.getMonth() || now.getFullYear() !== resetDate.getFullYear()) {
                await Settings.setSetting('monthly_visits', '1', 'number', 'Aylık ziyaret sayısı');
                await Settings.setSetting('last_visit_reset', now.toISOString(), 'text', 'Son reset tarihi');
            }

            // ✅ FIX: Ana kategoriler ve alt kategorileri sıralı getir
            const categories = await Category.findAll({
                where: {
                    visible: 1,
                    parent_id: null
                },
                include: [{
                    model: Category,
                    as: 'children',
                    where: { visible: 1 },
                    required: false,
                    order: [['order', 'ASC'], ['name', 'ASC']]
                }],
                order: [
                    ['order', 'ASC'],
                    ['name', 'ASC']
                ]
            });

            // Settings
            const settings = await getSettings();

            res.render('pages/home', {
                title: settings.site_title || 'RSAKA',
                categories,
                settings
            });

        } catch (error) {
            console.error('Home page error:', error);
            res.status(500).send('Sayfa yüklenirken hata oluştu');
        }
    },

    about: async (req, res) => {
        try {
            // Kategorileri sıralı çek (sidebar için)
            const categories = await Category.findAll({
                where: {
                    visible: 1,
                    parent_id: null
                },
                include: [{
                    model: Category,
                    as: 'children',
                    where: { visible: 1 },
                    required: false,
                    order: [['order', 'ASC'], ['name', 'ASC']]
                }],
                order: [
                    ['order', 'ASC'],
                    ['name', 'ASC']
                ]
            });

            // Settings
            const settings = await getSettings();

            res.render('pages/about', {
                layout: false,
                pageTitle: 'Hakkımızda',
                title: `Hakkımızda - ${settings.site_name || 'RSAKA'}`,
                content: settings.about_us || 'Hakkımızda içeriği henüz eklenmemiş.',
                categories,
                settings,
                currentCategory: null
            });
        } catch (error) {
            console.error('About page error:', error);
            res.status(500).render('pages/error', {
                title: 'Hata',
                message: 'Sayfa yüklenirken hata oluştu'
            });
        }
    },

    // İletişim sayfası
    contact: async (req, res) => {
        try {
            const contactInfo = {
                email: await Settings.getSetting('contact_email', ''),
                phone: await Settings.getSetting('contact_phone', '+90 532 123 45 67'),
                address: await Settings.getSetting('contact_address', 'İstanbul, Türkiye')
            };

            res.render('pages/contact', {
                title: 'İletişim',
                contactInfo
            });
        } catch (error) {
            console.error('Contact page error:', error);
            res.status(500).render('pages/error', {
                title: 'Hata',
                message: 'Sayfa yüklenirken hata oluştu'
            });
        }
    },


    // SEO - Sitemap
    sitemap: async (req, res) => {
        try {
            // Şablon dosyası yoktu (sayfa 500 veriyordu); XML burada üretiliyor
            const base = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
            const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const day = d => (d ? new Date(d).toISOString().slice(0, 10) : null);

            const [products, categories, blogs] = await Promise.all([
                Product.findAll({ where: { visible: 1, active: 1 }, attributes: ['slug', 'updatedAt'] }),
                Category.findAll({ where: { visible: 1 }, attributes: ['slug', 'updatedAt'] }),
                Blog.findAll({ where: { visible: 1, active: 1 }, attributes: ['slug', 'updatedAt'] })
            ]);

            const urls = [
                { loc: '/', priority: '1.0' },
                { loc: '/products', priority: '0.9' },
                { loc: '/references', priority: '0.6' },
                { loc: '/blog', priority: '0.6' },
                { loc: '/about', priority: '0.5' },
                { loc: '/contact', priority: '0.5' },
                ...categories.map(c => ({ loc: `/categories/${c.slug}`, lastmod: day(c.updatedAt), priority: '0.8' })),
                ...products.map(p => ({ loc: `/products/${p.slug}`, lastmod: day(p.updatedAt), priority: '0.7' })),
                ...blogs.map(b => ({ loc: `/blog/${b.slug}`, lastmod: day(b.updatedAt), priority: '0.5' }))
            ];

            const body = urls.map(u =>
                `  <url><loc>${esc(base + u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}<priority>${u.priority}</priority></url>`
            ).join(`
`);

            res.type('application/xml').send(
                `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>
`
            );
        } catch (error) {
            console.error('Sitemap error:', error);
            res.status(500).send('Sitemap oluşturulamadı');
        }
    },

    // SEO - Robots.txt
    robots: (req, res) => {
        res.set('Content-Type', 'text/plain');
        res.send(`User-agent: *
Allow: /
Disallow: /admin/
Sitemap: ${process.env.APP_URL}/sitemap.xml`);
    },

    favorites: async (req, res) => {
        try {
            // ✅ FIX: Kategorileri sıralı çek
            const categories = await Category.findAll({
                where: {
                    visible: 1,
                    parent_id: null
                },
                include: [{
                    model: Category,
                    as: 'children',
                    where: { visible: 1 },
                    required: false,
                    order: [['order', 'ASC'], ['name', 'ASC']]
                }],
                order: [
                    ['order', 'ASC'],
                    ['name', 'ASC']
                ]
            });

            // Settings
            const settings = await getSettings();

            res.render('pages/favorites', {
                pageTitle: 'Favorilerim',
                categories,
                settings
            });

        } catch (error) {
            console.error('Favorites page error:', error);
            res.status(500).render('pages/error', {
                title: 'Hata',
                message: 'Favoriler sayfası yüklenirken hata oluştu'
            });
        }
    }
};

module.exports = indexController;