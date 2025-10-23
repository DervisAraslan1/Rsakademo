const { Category, Product, Settings, sequelize } = require('../models');
const { Op } = require('sequelize');

const categoryController = {
    show: async (req, res) => {
        try {
            const { slug } = req.params;
            const page = parseInt(req.query.page) || 1;
            const limit = 18;
            const offset = (page - 1) * limit;
            const sort = req.query.sort || 'newest';

            const category = await Category.findOne({
                where: { slug, visible: 1 },
                include: [{
                    model: Category,
                    as: 'children',
                    where: { visible: 1 },
                    required: false
                }, {
                    model: Category,
                    as: 'parent',
                    where: { visible: 1 },
                    required: false
                }]
            });

            if (!category) {
                return res.status(404).render('pages/404', {
                    title: 'Kategori Bulunamadı',
                    message: 'Aradığınız kategori bulunamadı.'
                });
            }

            let order = [['createdAt', 'DESC']];
            switch (sort) {
                case 'price-low':
                    order = [['price', 'ASC']];
                    break;
                case 'price-high':
                    order = [['price', 'DESC']];
                    break;
                case 'name-asc':
                    order = [['name', 'ASC']];
                    break;
                case 'name-desc':
                    order = [['name', 'DESC']];
                    break;
            }

            let categoryIds = [category.id];
            if (category.children && category.children.length > 0) {
                categoryIds = categoryIds.concat(category.children.map(child => child.id));
            }

            const { count, rows: products } = await Product.findAndCountAll({
                where: { visible: 1, active: 1 },
                include: [{
                    model: Category,
                    as: 'categories',
                    where: {
                        id: { [Op.in]: categoryIds },
                        visible: 1
                    },
                    required: true
                }],
                limit,
                offset,
                order,
                distinct: true
            });

            // ✅ FIX: MariaDB NULLS FIRST desteklemiyor, CASE WHEN kullanıyoruz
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

            categories.forEach((cat, index) => {
                console.log(`\n${index + 1}. ${cat.name}`);
                console.log('   Alt Kategori:', cat.children ? cat.children.length : 0);
                if (cat.children && cat.children.length > 0) {
                    cat.children.forEach((child, i) => {
                        console.log(`      ${i + 1}. ${child.name} (${child.slug})`);
                    });
                }
            });

            const settingsData = await Settings.findAll();
            const settings = {};
            settingsData.forEach(s => {
                settings[s.key] = s.value;
            });

            const totalPages = Math.ceil(count / limit);

            res.render('pages/products/index', {
                title: `${category.name} - ${settings.site_name || 'RSAKA'}`,
                layout: 'pages/partials/layout',
                pageTitle: category.name,
                products,
                categories,
                settings,
                currentCategory: slug,
                currentPage: page,
                totalPages,
                totalProducts: count,
                hasMore: page < totalPages,
                sort
            });

        } catch (error) {
            console.error('Category page error:', error);
            res.status(500).render('pages/error', {
                title: 'Hata',
                message: 'Kategori sayfası yüklenirken hata oluştu'
            });
        }
    },

    showSubCategory: async (req, res) => {
        try {
            res.redirect(`/categories/${req.params.slug}`);
        } catch (error) {
            console.error('Sub category error:', error);
            res.status(500).render('pages/error', {
                title: 'Hata',
                message: 'Alt kategori yüklenirken hata oluştu'
            });
        }
    },

    loadMore: async (req, res) => {
        try {
            const { slug } = req.params;
            const page = parseInt(req.query.page) || 2;
            const limit = 18;
            const offset = (page - 1) * limit;
            const sort = req.query.sort || 'newest';

            const category = await Category.findOne({
                where: { slug, visible: 1 },
                include: [{
                    model: Category,
                    as: 'children',
                    where: { visible: 1 },
                    required: false
                }]
            });

            if (!category) {
                return res.status(404).json({
                    success: false,
                    message: 'Kategori bulunamadı'
                });
            }

            let order = [['createdAt', 'DESC']];
            switch (sort) {
                case 'price-low':
                    order = [['price', 'ASC']];
                    break;
                case 'price-high':
                    order = [['price', 'DESC']];
                    break;
                case 'name-asc':
                    order = [['name', 'ASC']];
                    break;
                case 'name-desc':
                    order = [['name', 'DESC']];
                    break;
            }

            let categoryIds = [category.id];
            if (category.children && category.children.length > 0) {
                categoryIds = categoryIds.concat(category.children.map(child => child.id));
            }

            const { count, rows: products } = await Product.findAndCountAll({
                where: { visible: 1, active: 1 },
                include: [{
                    model: Category,
                    as: 'categories',
                    where: {
                        id: { [Op.in]: categoryIds },
                        visible: 1
                    },
                    required: true
                }],
                limit,
                offset,
                order,
                distinct: true
            });

            const totalLoaded = offset + products.length;
            const hasMore = totalLoaded < count;

            res.json({
                success: true,
                products,
                hasMore,
                totalItems: count,
                loadedItems: totalLoaded,
                currentPage: page
            });

        } catch (error) {
            console.error('Category load more error:', error);
            res.status(500).json({
                success: false,
                message: 'Ürünler yüklenirken hata oluştu'
            });
        }
    }
};

module.exports = categoryController;