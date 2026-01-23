const { Product, Category, Settings } = require('../models');
const { Op } = require('sequelize');

const productController = {
    // Ana sayfa - ilk yükleme
    index: async (req, res) => {
        try {
            const limit = 18;
            const page = parseInt(req.query.page) || 1;
            const offset = (page - 1) * limit;
            const sort = req.query.sort || 'newest';

            // Sıralama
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

            const { count, rows: products } = await Product.findAndCountAll({
                where: {
                    visible: 1,
                    active: 1
                },
                include: [{
                    model: Category,
                    as: 'categories',
                    where: { visible: 1 },
                    required: false
                }],
                limit,
                offset,
                order,
                distinct: true
            });

            // Ana kategoriler ve alt kategorileri getir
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

            categories.forEach((cat, index) => {
                console.log(`\n${index + 1}. Ana Kategori:`, cat.name);
                console.log('   Slug:', cat.slug);
                console.log('   ID:', cat.id);
                console.log('   Parent ID:', cat.parent_id);
                console.log('   Alt Kategori Sayısı:', cat.children ? cat.children.length : 0);

                if (cat.children && cat.children.length > 0) {
                    cat.children.forEach((child, childIndex) => {
                        console.log(`      ${childIndex + 1}. Alt Kategori:`, child.name);
                        console.log('         Slug:', child.slug);
                        console.log('         ID:', child.id);
                        console.log('         Parent ID:', child.parent_id);
                    });
                }
            });

            // Settings
            const settingsData = await Settings.findAll();
            const settings = {};
            settingsData.forEach(setting => {
                settings[setting.key] = setting.value;
            });

            const totalPages = Math.ceil(count / limit);

            res.render('pages/products/index', {
                pageTitle: 'Tüm Ürünler',
                layout: 'pages/partials/layout',
                products,
                categories: categories,
                settings,
                currentCategory: null,
                currentPage: page,
                totalPages,
                totalProducts: count,
                hasMore: page < totalPages,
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

    // AJAX - Daha fazla ürün yükle
    loadMore: async (req, res) => {
        try {
            const page = parseInt(req.query.page) || 2;
            const limit = 18;
            const offset = (page - 1) * limit;
            const sort = req.query.sort || 'newest';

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

            const { count, rows: products } = await Product.findAndCountAll({
                where: {
                    visible: 1,
                    active: 1
                },
                include: [{
                    model: Category,
                    as: 'categories',
                    where: { visible: 1 },
                    required: false
                }],
                //limit,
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
            console.error('Load more products error:', error);
            res.status(500).json({
                success: false,
                message: 'Ürünler yüklenirken hata oluştu'
            });
        }
    },

    // Kategori sayfası - hem ana hem alt kategoriler için
    category: async (req, res) => {
        try {
            const { categorySlug } = req.params;
            const limit = 18;
            const sort = req.query.sort || 'newest';

            // Kategoriyi bul (ana veya alt kategori olabilir)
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

            // Sıralama
            let order = [['createdAt', 'DESC']];
            switch (sort) {
                case 'price-low':
                    order = [['price', 'ASC']];
                    break;
                case 'price-high':
                    order = [['price', 'DESC']];
                    break;
                case 'name':
                    order = [['name', 'ASC']];
                    break;
                case 'featured':
                    order = [['featured', 'DESC'], ['createdAt', 'DESC']];
                    break;
            }

            // Kategori ve alt kategorilerindeki ürünleri getir
            let categoryIds = [category.id];

            // Eğer ana kategori ise, alt kategorilerini de dahil et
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
                offset: 0,
                order,
                distinct: true
            });

            // Sidebar için tüm kategorileri getir
            const allCategories = await Category.findAll({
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


            allCategories.forEach((cat, index) => {
                console.log(`\n${index + 1}. Ana Kategori:`, cat.name);
                console.log('   Slug:', cat.slug);
                console.log('   Alt Kategori Sayısı:', cat.children ? cat.children.length : 0);

                if (cat.children && cat.children.length > 0) {
                    cat.children.forEach((child, childIndex) => {
                        console.log(`      ${childIndex + 1}. Alt Kategori:`, child.name);
                        console.log('         Slug:', child.slug);
                    });
                }
            });

            // Settings'i çek
            const settingsData = await Settings.findAll();
            const settings = {};
            settingsData.forEach(s => {
                settings[s.key] = s.value;
            });

            const totalPages = Math.ceil(count / limit);

            res.render('pages/products/index', {
                pageTitle: category.name,
                products,
                categories: allCategories,
                settings,
                currentCategory: categorySlug,
                currentPage: 1,
                totalPages,
                totalProducts: count,
                hasMore: products.length < count,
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

    // AJAX - Kategori için lazy loading
    categoryLoadMore: async (req, res) => {
        try {
            const { categorySlug } = req.params;
            const page = parseInt(req.query.page) || 2;
            const limit = 18;
            const offset = (page - 1) * limit;
            const sort = req.query.sort || 'newest';

            const category = await Category.findOne({
                where: { slug: categorySlug, visible: 1 },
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
                case 'name':
                    order = [['name', 'ASC']];
                    break;
                case 'featured':
                    order = [['featured', 'DESC'], ['createdAt', 'DESC']];
                    break;
            }

            // Kategori ve alt kategorilerindeki ürünleri getir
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
    },

    search: async (req, res) => {
        try {
            const query = req.query.q || '';
            const limit = 18;
            const sort = req.query.sort || 'relevance';

            if (!query.trim()) {
                return res.render('pages/search', {
                    title: 'Arama',
                    products: [],
                    query: '',
                    totalItems: 0,
                    loadedItems: 0,
                    hasMore: false
                });
            }

            let order = [['createdAt', 'DESC']];
            if (sort === 'price-low') order = [['price', 'ASC']];
            else if (sort === 'price-high') order = [['price', 'DESC']];
            else if (sort === 'name') order = [['name', 'ASC']];

            const { count, rows: products } = await Product.findAndCountAll({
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
                    required: false
                }],
                limit,
                offset: 0,
                order
            });

            res.render('pages/search', {
                title: `"${query}" için Arama Sonuçları`,
                products,
                query,
                currentSort: sort,
                totalItems: count,
                loadedItems: products.length,
                hasMore: products.length < count
            });

        } catch (error) {
            console.error('Search error:', error);
            res.status(500).render('pages/error', {
                title: 'Hata',
                message: 'Arama yapılırken hata oluştu'
            });
        }
    },

    searchLoadMore: async (req, res) => {
        try {
            const query = req.query.q || '';
            const page = parseInt(req.query.page) || 2;
            const limit = 18;
            const offset = (page - 1) * limit;
            const sort = req.query.sort || 'relevance';

            if (!query.trim()) {
                return res.json({
                    success: false,
                    message: 'Arama sorgusu gerekli'
                });
            }

            let order = [['createdAt', 'DESC']];
            if (sort === 'price-low') order = [['price', 'ASC']];
            else if (sort === 'price-high') order = [['price', 'DESC']];
            else if (sort === 'name') order = [['name', 'ASC']];

            const { count, rows: products } = await Product.findAndCountAll({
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
                    required: false
                }],
                limit,
                offset,
                order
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
            console.error('Search load more error:', error);
            res.status(500).json({
                success: false,
                message: 'Ürünler yüklenirken hata oluştu'
            });
        }
    },

    show: async (req, res) => {
        try {
            const { slug } = req.params;

            const product = await Product.findOne({
                where: {
                    slug,
                    visible: 1,
                    active: 1
                },
                include: [{
                    model: Category,
                    as: 'categories',
                    where: { visible: 1 },
                    required: false
                }]
            });

            if (!product) {
                return res.status(404).render('pages/404', {
                    title: 'Ürün Bulunamadı',
                    message: 'Aradığınız ürün bulunamadı.'
                });
            }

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

            // Settings'i çek
            const settingsData = await Settings.findAll();
            const settings = {};
            settingsData.forEach(s => {
                settings[s.key] = s.value;
            });

            // Benzer ürünler
            let relatedProducts = [];
            if (product.categories && product.categories.length > 0) {
                const categoryIds = product.categories.map(cat => cat.id);

                relatedProducts = await Product.findAll({
                    where: {
                        visible: 1,
                        active: 1,
                        id: { [Op.ne]: product.id }
                    },
                    include: [{
                        model: Category,
                        as: 'categories',
                        where: {
                            visible: 1,
                            id: { [Op.in]: categoryIds }
                        },
                        required: true
                    }],
                    limit: 4,
                    order: [['featured', 'DESC'], ['createdAt', 'DESC']]
                });
            }

            // ✅ Ürünün kategorisini belirle (sidebar'da active olması için)
            let currentCategory = null;
            if (product.categories && product.categories.length > 0) {
                // İlk kategorinin slug'ını al
                currentCategory = product.categories[0].slug;
            }

            res.render('pages/products/product-detail', {
                layout: 'pages/partials/layout',
                pageTitle: product.name,  // ✅ Eklendi
                product,
                categories,
                settings,
                currentCategory,  // ✅ Eklendi - sidebar için gerekli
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

    addToFavorites: async (req, res) => {
        try {
            const { productId } = req.body;

            const product = await Product.findOne({
                where: {
                    id: productId,
                    visible: 1,
                    active: 1
                }
            });

            if (!product) {
                return res.status(404).json({
                    success: false,
                    message: 'Ürün bulunamadı'
                });
            }

            res.json({
                success: true,
                message: 'Ürün favorilere eklendi',
                product: {
                    id: product.id,
                    name: product.name,
                    slug: product.slug,
                    price: product.price,
                    images: product.images
                }
            });

        } catch (error) {
            console.error('Add to favorites error:', error);
            res.status(500).json({
                success: false,
                message: 'Favorilere eklenirken hata oluştu'
            });
        }
    },

    removeFromFavorites: async (req, res) => {
        try {
            res.json({
                success: true,
                message: 'Ürün favorilerden çıkarıldı'
            });
        } catch (error) {
            console.error('Remove from favorites error:', error);
            res.status(500).json({
                success: false,
                message: 'Favorilerden çıkarılırken hata oluştu'
            });
        }
    },

    quickView: async (req, res) => {
        try {
            const { productId } = req.params;

            const product = await Product.findOne({
                where: {
                    id: productId,
                    visible: 1,
                    active: 1
                },
                include: [{
                    model: Category,
                    as: 'categories',
                    where: { visible: 1 },
                    required: false
                }]
            });

            if (!product) {
                return res.status(404).json({
                    success: false,
                    message: 'Ürün bulunamadı'
                });
            }

            res.json({
                success: true,
                product
            });

        } catch (error) {
            console.error('Quick view error:', error);
            res.status(500).json({
                success: false,
                message: 'Ürün bilgileri alınırken hata oluştu'
            });
        }
    },
    getByIds: async (req, res) => {
        try {
            const { ids } = req.body;

            if (!ids || !Array.isArray(ids) || ids.length === 0) {
                return res.json({ success: true, products: [] });
            }

            const products = await Product.findAll({
                where: {
                    id: { [Op.in]: ids },
                    visible: 1,
                    active: 1
                },
                include: [{
                    model: Category,
                    as: 'categories',
                    where: { visible: 1 },
                    required: false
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