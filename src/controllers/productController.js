const { Product, Category, Settings } = require('../models');
const { getSettings } = require('../utils/settings');
const { Op } = require('sequelize');

const { toPage } = require('../utils/paging');
const uniqueProducts = (products) => {
    const map = new Map();
    products.forEach(p => map.set(p.id, p));
    return Array.from(map.values());
};

// ID sırasını koru (MySQL 8'de IN sorgusu sıralama garantisi vermez)
const sortByIds = (products, ids) => {
    const map = new Map(products.map(p => [p.id, p]));
    return ids.map(id => map.get(id)).filter(Boolean);
};

const productController = {

    // Ana sayfa - pagination ile
    index: async (req, res) => {
        try {
            const limit = 18;
            const page = toPage(req.query.page, 1);
            const offset = (page - 1) * limit;
            const sort = req.query.sort || 'newest';

            let order = [['createdAt', 'DESC']];
            switch (sort) {
                case 'price-low': order = [['price', 'ASC']]; break;
                case 'price-high': order = [['price', 'DESC']]; break;
                case 'name-asc': order = [['name', 'ASC']]; break;
                case 'name-desc': order = [['name', 'DESC']]; break;
            }

            // Önce ID listesini al (JOIN olmadan, clean offset/limit)
            const { count, rows: productRows } = await Product.findAndCountAll({
                where: { visible: 1, active: 1 },
                attributes: ['id'],
                limit,
                offset,
                order,
                distinct: true
            });

            const productIds = productRows.map(p => p.id);

            // Sonra bu ID'lere göre kategori ile birlikte çek (order YOK)
            const rawProducts = productIds.length > 0
                ? uniqueProducts(await Product.findAll({
                    where: { id: { [Op.in]: productIds } },
                    include: [{
                        model: Category,
                        as: 'categories',
                        where: { visible: 1 },
                        required: false,
                        through: { attributes: [] }
                    }]
                }))
                : [];

            // İlk sorgunun sıralamasını koru
            const products = sortByIds(rawProducts, productIds);

            const categories = await Category.findAll({
                where: { visible: 1, parent_id: null },
                include: [{
                    model: Category,
                    as: 'children',
                    where: { visible: 1 },
                    required: false
                }],
                order: [['name', 'ASC'], [{ model: Category, as: 'children' }, 'name', 'ASC']]
            });

            const settings = await getSettings();

            const totalPages = Math.ceil(count / limit);

            res.render('pages/products/index', {
                pageTitle: 'Tüm Ürünler',
                layout: 'pages/partials/layout',
                products,
                categories,
                settings,
                currentCategory: null,
                currentPage: page,
                totalPages,
                totalProducts: count,
                sort
            });

        } catch (error) {
            console.error('Products page error:', error);
            res.status(500).render('pages/error', {
                title: 'Hata',
                message: 'Ürünler yüklenirken hata oluştu'
            });
        }
    },

    // Kategori sayfası - pagination ile
    category: async (req, res) => {
        try {
            const { categorySlug } = req.params;
            const limit = 18;
            const page = toPage(req.query.page, 1);
            const offset = (page - 1) * limit;
            const sort = req.query.sort || 'newest';

            const category = await Category.findOne({
                where: { slug: categorySlug, visible: 1 },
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
                case 'price-low': order = [['price', 'ASC']]; break;
                case 'price-high': order = [['price', 'DESC']]; break;
                case 'name': order = [['name', 'ASC']]; break;
                case 'featured': order = [['featured', 'DESC'], ['createdAt', 'DESC']]; break;
            }

            let categoryIds = [category.id];
            if (category.children && category.children.length > 0) {
                categoryIds = categoryIds.concat(category.children.map(child => child.id));
            }

            // Önce bu kategorilerdeki ürün ID'lerini al
            const { count, rows: productRows } = await Product.findAndCountAll({
                where: { visible: 1, active: 1 },
                attributes: ['id'],
                include: [{
                    model: Category,
                    as: 'categories',
                    where: { id: { [Op.in]: categoryIds }, visible: 1 },
                    required: true,
                    through: { attributes: [] }
                }],
                limit,
                offset,
                order,
                distinct: true,
                subQuery: false
            });

            const productIds = productRows.map(p => p.id);

            // Sonra kategori bilgileriyle birlikte çek (order YOK)
            const rawProducts = productIds.length > 0
                ? uniqueProducts(await Product.findAll({
                    where: { id: { [Op.in]: productIds } },
                    include: [{
                        model: Category,
                        as: 'categories',
                        where: { visible: 1 },
                        required: false,
                        through: { attributes: [] }
                    }]
                }))
                : [];

            // İlk sorgunun sıralamasını koru
            const products = sortByIds(rawProducts, productIds);

            const allCategories = await Category.findAll({
                where: { visible: 1, parent_id: null },
                include: [{
                    model: Category,
                    as: 'children',
                    where: { visible: 1 },
                    required: false
                }],
                order: [['name', 'ASC'], [{ model: Category, as: 'children' }, 'name', 'ASC']]
            });

            const settings = await getSettings();

            const totalPages = Math.ceil(count / limit);

            res.render('pages/products/index', {
                pageTitle: category.name,
                products,
                categories: allCategories,
                settings,
                currentCategory: categorySlug,
                currentPage: page,
                totalPages,
                totalProducts: count,
                sort,
                category
            });

        } catch (error) {
            console.error('Category page error:', error);
            res.status(500).render('pages/error', {
                title: 'Hata',
                message: 'Kategori yüklenirken hata oluştu'
            });
        }
    },

    search: async (req, res) => {
        try {
            // Ayrı bir arama şablonu yoktu (sayfa 500 veriyordu); ürün listesi şablonu kullanılıyor
            const query = String(req.query.q || '').trim().slice(0, 100);
            const limit = 18;
            const page = toPage(req.query.page, 1);
            const offset = (page - 1) * limit;
            const sort = ['newest', 'oldest', 'name'].includes(req.query.sort) ? req.query.sort : 'newest';

            let order = [['createdAt', 'DESC']];
            if (sort === 'oldest') order = [['createdAt', 'ASC']];
            else if (sort === 'name') order = [['name', 'ASC']];

            let count = 0, products = [];
            if (query) {
                const result = await Product.findAndCountAll({
                    where: {
                        visible: 1,
                        active: 1,
                        [Op.or]: [
                            { name: { [Op.like]: `%${query}%` } },
                            { description: { [Op.like]: `%${query}%` } },
                            { material: { [Op.like]: `%${query}%` } },
                            { color: { [Op.like]: `%${query}%` } }
                        ]
                    },
                    include: [{
                        model: Category,
                        as: 'categories',
                        where: { visible: 1 },
                        required: false,
                        through: { attributes: [] }
                    }],
                    limit,
                    offset,
                    order,
                    distinct: true
                });
                count = result.count;
                products = result.rows;
            }

            const categories = await Category.findAll({
                where: { visible: 1, parent_id: null },
                order: [['order', 'ASC'], ['name', 'ASC']]
            });
            const settings = await getSettings();

            res.render('pages/products/index', {
                pageTitle: query ? `"${query}" için sonuçlar` : 'Arama',
                layout: 'pages/partials/layout',
                products,
                categories,
                settings,
                currentCategory: null,
                currentPage: page,
                totalPages: Math.ceil(count / limit),
                totalProducts: count,
                sort,
                query
            });

        } catch (error) {
            console.error('Search error:', error);
            res.status(500).render('pages/error', {
                title: 'Hata',
                message: 'Arama yapılırken hata oluştu'
            });
        }
    },

    show: async (req, res) => {
        try {
            const { slug } = req.params;

            const product = await Product.findOne({
                where: { slug, visible: 1, active: 1 },
                include: [{
                    model: Category,
                    as: 'categories',
                    where: { visible: 1 },
                    required: false,
                    through: { attributes: [] }
                }]
            });

            if (!product) {
                return res.status(404).render('pages/404', {
                    title: 'Ürün Bulunamadı',
                    message: 'Aradığınız ürün bulunamadı.'
                });
            }

            const categories = await Category.findAll({
                where: { visible: 1, parent_id: null },
                include: [{
                    model: Category,
                    as: 'children',
                    where: { visible: 1 },
                    required: false
                }],
                order: [['name', 'ASC'], [{ model: Category, as: 'children' }, 'name', 'ASC']]
            });

            const settings = await getSettings();

            let relatedProducts = [];
            if (product.categories && product.categories.length > 0) {
                const categoryIds = product.categories.map(cat => cat.id);
                relatedProducts = await Product.findAll({
                    where: { visible: 1, active: 1, id: { [Op.ne]: product.id } },
                    include: [{
                        model: Category,
                        as: 'categories',
                        where: { visible: 1, id: { [Op.in]: categoryIds } },
                        required: true,
                        through: { attributes: [] }
                    }],
                    limit: 4,
                    order: [['featured', 'DESC'], ['createdAt', 'DESC']]
                });
            }

            let currentCategory = null;
            if (product.categories && product.categories.length > 0) {
                currentCategory = product.categories[0].slug;
            }

            res.render('pages/products/product-detail', {
                layout: 'pages/partials/layout',
                pageTitle: product.name,
                product,
                categories,
                settings,
                currentCategory,
                relatedProducts
            });

        } catch (error) {
            console.error('Product detail error:', error);
            res.status(500).render('pages/error', {
                title: 'Hata',
                message: 'Ürün detayı yüklenirken hata oluştu'
            });
        }
    },

    quickView: async (req, res) => {
        try {
            const { productId } = req.params;
            const product = await Product.findOne({
                where: { id: productId, visible: 1, active: 1 },
                include: [{
                    model: Category,
                    as: 'categories',
                    where: { visible: 1 },
                    required: false,
                    through: { attributes: [] }
                }]
            });

            if (!product) {
                return res.status(404).json({ success: false, message: 'Ürün bulunamadı' });
            }

            res.json({ success: true, product });

        } catch (error) {
            console.error('Quick view error:', error);
            res.status(500).json({ success: false, message: 'Ürün bilgileri alınırken hata oluştu' });
        }
    },

    addToFavorites: async (req, res) => {
        try {
            const { productId } = req.body;
            const product = await Product.findOne({ where: { id: productId, visible: 1, active: 1 } });
            if (!product) return res.status(404).json({ success: false, message: 'Ürün bulunamadı' });

            res.json({
                success: true,
                message: 'Ürün favorilere eklendi',
                product: { id: product.id, name: product.name, slug: product.slug, price: product.price, images: product.images }
            });
        } catch (error) {
            console.error('Add to favorites error:', error);
            res.status(500).json({ success: false, message: 'Favorilere eklenirken hata oluştu' });
        }
    },

    removeFromFavorites: async (req, res) => {
        try {
            res.json({ success: true, message: 'Ürün favorilerden çıkarıldı' });
        } catch (error) {
            res.status(500).json({ success: false, message: 'Favorilerden çıkarılırken hata oluştu' });
        }
    },

    getByIds: async (req, res) => {
        try {
            const { ids } = req.body;
            if (!ids || !Array.isArray(ids) || ids.length === 0) {
                return res.json({ success: true, products: [] });
            }
            // Favoriler tarayıcıda tutuluyor; makul bir üst sınır koy ve sadece sayısal id kabul et
            const safeIds = ids.map(id => parseInt(id, 10)).filter(Number.isFinite).slice(0, 100);
            const products = await Product.findAll({
                where: { id: { [Op.in]: safeIds }, visible: 1, active: 1 },
                include: [{
                    model: Category,
                    as: 'categories',
                    where: { visible: 1 },
                    required: false,
                    through: { attributes: [] }
                }]
            });
            res.json({ success: true, products });
        } catch (error) {
            console.error('Get products by IDs error:', error);
            res.status(500).json({ success: false, message: 'Ürünler yüklenirken hata oluştu' });
        }
    }
};

module.exports = productController;