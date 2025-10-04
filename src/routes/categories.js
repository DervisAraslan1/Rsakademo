// src/routes/categories.js
const express = require('express');
const router = express.Router();
const categoryController = require('../controllers/categoryController');

// AJAX - Lazy loading endpoint
router.get('/api/:slug/load-more', categoryController.loadMore);

// Kategori sayfası
router.get('/:slug', categoryController.show);

// Alt kategori
router.get('/:parentSlug/:slug', categoryController.showSubCategory);

module.exports = router;