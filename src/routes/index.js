// src/routes/index.js - Ana sayfa routes
const express = require('express');
const router = express.Router();
const indexController = require('../controllers/indexController');
const contactController = require('../controllers/contactController');
const referenceController = require('../controllers/referenceController');

// Ana sayfa
router.get('/', indexController.home);

// Hakkımızda, iletişim gibi statik sayfalar
router.get('/about', indexController.about);
router.get('/favorites', indexController.favorites);

// Referanslar
router.get('/references', referenceController.index);

// İletişim
router.get('/contact', contactController.index);
router.post('/contact', contactController.submit);

// Sitemap ve robots.txt
router.get('/sitemap.xml', indexController.sitemap);
router.get('/robots.txt', indexController.robots);

module.exports = router;