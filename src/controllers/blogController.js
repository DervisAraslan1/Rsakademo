// src/controllers/blogController.js
const { Blog, Category, Settings, sequelize } = require('../models');
const { Op } = require('sequelize');

const blogController = {
    // Blog listesi - ilk yükleme
    index: async (req, res) => {
        try {
            const limit = 12;
            const page = parseInt(req.query.page) || 1;
            const offset = (page - 1) * limit;

            const { count, rows: blogs } = await Blog.findAndCountAll({
                where: {
                    visible: 1,
                    active: 1
                },
                limit,
                offset,
                order: [['published_at', 'DESC'], ['createdAt', 'DESC']]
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

            const totalPages = Math.ceil(count / limit);

            res.render('pages/blog/index', {
                pageTitle: 'Blog',
                layout: 'pages/partials/layout',
                blogs,
                categories,
                settings,
                currentCategory: null,
                currentPage: page,
                totalPages,
                totalBlogs: count,
                hasMore: page < totalPages
            });

        } catch (error) {
            console.error('Blog page error:', error);
            res.status(500).render('pages/error', {
                title: 'Hata',
                message: 'Blog sayfası yüklenirken hata oluştu'
            });
        }
    },

    // AJAX - Daha fazla blog yükle
    loadMore: async (req, res) => {
        try {
            const page = parseInt(req.query.page) || 2;
            const limit = 12;
            const offset = (page - 1) * limit;

            const { count, rows: blogs } = await Blog.findAndCountAll({
                where: {
                    visible: 1,
                    active: 1
                },
                limit,
                offset,
                order: [['published_at', 'DESC'], ['createdAt', 'DESC']]
            });

            const totalLoaded = offset + blogs.length;
            const hasMore = totalLoaded < count;

            res.json({
                success: true,
                blogs,
                hasMore,
                totalItems: count,
                loadedItems: totalLoaded,
                currentPage: page
            });

        } catch (error) {
            console.error('Load more blogs error:', error);
            res.status(500).json({
                success: false,
                message: 'Bloglar yüklenirken hata oluştu'
            });
        }
    },

    // Blog detay sayfası
    show: async (req, res) => {
        try {
            const { slug } = req.params;

            const blog = await Blog.findOne({
                where: {
                    slug,
                    visible: 1,
                    active: 1
                }
            });

            if (!blog) {
                return res.status(404).render('pages/404', {
                    title: 'Blog Bulunamadı',
                    message: 'Aradığınız blog yazısı bulunamadı.'
                });
            }

            // Görüntülenme sayısını artır
            await blog.increment('views');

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

            // Son bloglar (sidebar için)
            const recentBlogs = await Blog.findAll({
                where: {
                    visible: 1,
                    active: 1,
                    id: { [Op.ne]: blog.id }
                },
                limit: 5,
                order: [['published_at', 'DESC'], ['createdAt', 'DESC']]
            });

            // İlgili bloglar
            const relatedBlogs = await Blog.findAll({
                where: {
                    visible: 1,
                    active: 1,
                    id: { [Op.ne]: blog.id }
                },
                limit: 3,
                order: [['published_at', 'DESC'], ['createdAt', 'DESC']]
            });

            res.render('pages/blog/detail', {
                layout: 'pages/partials/layout',
                pageTitle: blog.title,
                blog,
                categories,
                settings,
                currentCategory: null,
                recentBlogs,
                relatedBlogs
            });

        } catch (error) {
            console.error('Blog detail error:', error);
            res.status(500).render('pages/error', {
                title: 'Hata',
                message: 'Blog detayı yüklenirken hata oluştu'
            });
        }
    }
};

module.exports = blogController;