// src/controllers/indexController.js - Ana sayfa controller
const { Product, Category, Settings, sequelize } = require('../models');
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
            const settingsData = await Settings.findAll();
            const settings = {};
            settingsData.forEach(setting => {
                settings[setting.key] = setting.value;
            });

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
            const settingsData = await Settings.findAll();
            const settings = {};
            settingsData.forEach(setting => {
                settings[setting.key] = setting.value;
            });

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
                email: await Settings.getSetting('contact_email', 'info@mobilyadunyasi.com'),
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

    // İletişim form submit
    contactPost: async (req, res) => {
        try {
            const { name, email, phone, message } = req.body;

            // TODO: Email gönderme işlemi burada olacak
            console.log('Contact form:', { name, email, phone, message });

            res.json({
                success: true,
                message: 'Mesajınız başarıyla gönderildi. En kısa sürede size dönüş yapacağız.'
            });
        } catch (error) {
            console.error('Contact form error:', error);
            res.status(500).json({
                success: false,
                message: 'Mesaj gönderilirken hata oluştu.'
            });
        }
    },

    // SEO - Sitemap
    sitemap: async (req, res) => {
        try {
            const products = await Product.findAll({
                where: { visible: 1 },
                attributes: ['slug', 'updatedAt']
            });

            const categories = await Category.findAll({
                where: { visible: 1 },
                attributes: ['slug', 'updatedAt']
            });

            res.set('Content-Type', 'text/xml');
            res.render('sitemap', { products, categories });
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
            const settingsData = await Settings.findAll();
            const settings = {};
            settingsData.forEach(s => {
                settings[s.key] = s.value;
            });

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