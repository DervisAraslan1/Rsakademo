// src/routes/blog.js
const express = require('express');
const router = express.Router();
const blogController = require('../controllers/blogController');

// Blog listesi - normal sayfa yüklemesi
router.get('/', blogController.index);

// AJAX ile lazy loading endpoint
router.get('/api/load-more', blogController.loadMore);

// Blog detayı (en sonda olmalı)
router.get('/:slug', blogController.show);

module.exports = router;