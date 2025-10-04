const express = require('express');
const router = express.Router();
const productController = require('../controllers/productController');

// Tüm ürünler - normal sayfa yüklemesi
router.get('/', productController.index);

// AJAX ile lazy loading endpoint
router.get('/api/load-more', productController.loadMore);
router.post('/api/by-ids', productController.getByIds);

// Kategori sayfası
router.get('/category/:categorySlug', productController.category);

// AJAX - kategori için lazy loading
router.get('/api/category/:categorySlug/load-more', productController.categoryLoadMore);

// Arama
router.get('/search', productController.search);

// AJAX - arama için lazy loading
router.get('/api/search/load-more', productController.searchLoadMore);


// Ürün detayı (en sonda olmalı)
router.get('/:slug', productController.show);

// Favoriler (LocalStorage bazlı)
router.post('/favorites/add', productController.addToFavorites);
router.post('/favorites/remove', productController.removeFromFavorites);

// Hızlı görünüm
router.get('/api/quick-view/:productId', productController.quickView);

module.exports = router;