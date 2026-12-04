const express = require('express');
const router = express.Router();
const productController = require('../controllers/productController');
const { apiLimiter } = require('../middleware/rateLimiter');

// Favoriler (slug çakışmaması için EN ÜSTTE olmalı)
router.post('/favorites/add', productController.addToFavorites);
router.post('/favorites/remove', productController.removeFromFavorites);

// Tüm ürünler
router.get('/', productController.index);

// ID listesiyle ürün getir
router.post('/api/by-ids', apiLimiter, productController.getByIds);

// Hızlı görünüm
router.get('/api/quick-view/:productId', apiLimiter, productController.quickView);

// Arama
router.get('/search', productController.search);

// Kategori sayfası
router.get('/category/:categorySlug', productController.category);

// Ürün detayı (en sonda olmalı)
router.get('/:slug', productController.show);

module.exports = router;