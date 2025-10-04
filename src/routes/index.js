// src/routes/index.js - Ana sayfa routes
const express = require('express');
const router = express.Router();
const indexController = require('../controllers/indexController');
const contactController = require('../controllers/contactController');

// Ana sayfa
router.get('/', indexController.home);

// Hakkımızda, iletişim gibi statik sayfalar
router.get('/about', indexController.about);
router.get('/favorites', indexController.favorites);

// Sitemap ve robots.txt
router.get('/sitemap.xml', indexController.sitemap);
router.get('/robots.txt', indexController.robots);

router.get('/contact', contactController.index);
router.post('/contact', contactController.submit);

module.exports = router;



