// src/routes/api.js - Herkese açık JSON API
const express = require('express');
const router = express.Router();
const apiController = require('../controllers/apiController');
const { apiLimiter } = require('../middleware/rateLimiter');

router.use(apiLimiter);

// Sabit yollar parametreli '/products/:id' yolundan ÖNCE gelmeli; yoksa 'recent', 'filter' id sanılır
router.get('/products/recent', apiController.recentProducts);
router.get('/products/filter', apiController.filterProducts);
router.post('/products/view', apiController.addProductView);

router.get('/products', apiController.products);
router.get('/products/:id', apiController.product);
router.get('/categories', apiController.categories);
router.get('/sliders', apiController.sliders);
router.get('/settings', apiController.settings);

// Arama
router.get('/search/products', apiController.searchProducts);
router.get('/search/suggestions', apiController.searchSuggestions);

router.get('/categories/:slug/products', apiController.categoryProducts);

module.exports = router;
