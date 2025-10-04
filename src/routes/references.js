// src/routes/references.js
const express = require('express');
const router = express.Router();
const referenceController = require('../controllers/referenceController');

router.get('/', referenceController.index);

module.exports = router;