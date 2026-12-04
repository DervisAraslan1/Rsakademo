// src/routes/admin.js
const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const adminProductController = require('../controllers/admin/productController');
const adminCategoryController = require('../controllers/admin/categoryController');
const adminSliderController = require('../controllers/admin/sliderController');
const adminSettingsController = require('../controllers/admin/settingsController');
const adminLogsController = require('../controllers/admin/logsController');
const adminBlogController = require('../controllers/admin/blogController');
const { adminAuth, superAdminAuth } = require('../middleware/adminAuth');
const { uploadMiddleware, handleUploadError } = require('../middleware/upload');
const loadAdminSettings = require('../middleware/adminSettings');
const passAdminToLayout = require('../middleware/passAdminToLayout');
const contactController = require('../controllers/contactController');
const adminReferenceController = require('../controllers/admin/referenceController');
const backupController = require('../controllers/admin/backupController');
const accountController = require('../controllers/admin/accountController');
const { adminLoginLimiter } = require('../middleware/rateLimiter');

// Tüm admin route'larına settings middleware'ini ekle
router.use(loadAdminSettings);
router.use(passAdminToLayout);

// Admin login (auth olmadan)
router.get('/login', adminController.loginPage);
router.post('/login', adminLoginLimiter, adminController.login);
router.get('/logout', adminController.logout);

// Admin auth middleware - bundan sonraki tüm route'lar auth gerektirir
router.use(adminAuth);

// Dashboard
router.get('/', adminController.dashboard);
router.get('/dashboard', adminController.dashboard);

// Products Management
router.get('/products', adminProductController.index);
router.get('/products/create', adminProductController.create);
router.post('/products', uploadMiddleware.array('images', 5), adminProductController.store);
router.get('/products/:id/edit', adminProductController.edit);
router.post('/products/:id/update', uploadMiddleware.array('images', 5), adminProductController.update);
router.post('/products/:id/delete', adminProductController.destroy);
router.get('/products/:id', adminProductController.show);
router.post('/products/:id/restore', superAdminAuth, adminProductController.restore);

// Categories Management
router.get('/categories', adminCategoryController.index);
router.get('/categories/create', adminCategoryController.create);
router.post('/categories', adminCategoryController.store);
router.get('/categories/:id/edit', adminCategoryController.edit);
router.post('/categories/:id/update', adminCategoryController.update);
router.get('/categories/:id/delete', adminCategoryController.deleteForm);
router.post('/categories/:id/delete', adminCategoryController.destroy);
router.post('/categories/:id/set-parent', adminCategoryController.setParent);
router.post('/categories/:id/restore', superAdminAuth, adminCategoryController.restore);
router.post('/categories/update-order', adminCategoryController.updateOrder);

// Slider Management
router.get('/sliders', adminSliderController.index);
router.get('/sliders/create', adminSliderController.create);
router.post('/sliders', uploadMiddleware.single('image'), adminSliderController.store);
router.get('/sliders/:id/edit', adminSliderController.edit);
router.post('/sliders/:id/update', uploadMiddleware.single('image'), adminSliderController.update);
router.post('/sliders/:id/delete', adminSliderController.destroy);
router.post('/sliders/:id/order', adminSliderController.updateOrder);

// Settings Management
router.get('/settings', adminSettingsController.index);
router.post('/settings', uploadMiddleware.fields([
    { name: 'site_logo', maxCount: 1 },
    { name: 'site_favicon', maxCount: 1 },
    { name: 'default_product_image', maxCount: 1 },
    { name: 'home_background', maxCount: 1 },
    { name: 'about_image', maxCount: 1 },
    { name: 'catalog_pdf', maxCount: 1 }
]), adminSettingsController.update);

// ✅ Logs Management - Sadece Süper Admin
router.get('/logs', superAdminAuth, adminLogsController.index);
router.get('/logs/:id', superAdminAuth, adminLogsController.show);
router.post('/logs/clear', superAdminAuth, adminLogsController.clear);

// Kendi hesabı (her admin)
router.post('/account/password', accountController.changePassword);
router.post('/account/password/dismiss', accountController.dismissPrompt);

// Yedekleme (sadece süper admin)
router.get('/backups', superAdminAuth, backupController.index);
router.post('/backups/run', superAdminAuth, backupController.run);
router.post('/backups/schedule', superAdminAuth, backupController.saveSchedule);
router.post('/backups/telegram', superAdminAuth, backupController.saveTelegram);
router.post('/backups/telegram/remove', superAdminAuth, backupController.removeTelegram);
router.post('/backups/telegram/find-chat', superAdminAuth, backupController.findTelegramChat);
router.post('/backups/telegram/test', superAdminAuth, backupController.testTelegram);
router.post('/backups/drive/client', superAdminAuth, backupController.saveDriveClient);
router.get('/backups/drive/connect', superAdminAuth, backupController.connectDrive);
router.get('/backups/drive/callback', superAdminAuth, backupController.driveCallback);
router.post('/backups/drive/disconnect', superAdminAuth, backupController.disconnectDrive);
router.get('/backups/files/:file', superAdminAuth, backupController.download);
router.post('/backups/files/:file/delete', superAdminAuth, backupController.destroy);

// Contacts
router.get('/contacts', contactController.adminList);
router.get('/contacts/:id', contactController.adminShow);
router.post('/contacts/:id/delete', contactController.adminDelete);
router.post('/contacts/:id/status', contactController.adminUpdateStatus);

// ✅ Reference Management
router.get('/references', adminReferenceController.index);
router.get('/references/create', adminReferenceController.create);
router.post('/references', uploadMiddleware.single('image'), adminReferenceController.store); // ✅ /store kaldırıldı
router.get('/references/:id/edit', adminReferenceController.edit);
router.post('/references/:id/update', uploadMiddleware.single('image'), adminReferenceController.update);
router.post('/references/:id/delete', adminReferenceController.destroy);
router.post('/references/:id/restore', superAdminAuth, adminReferenceController.restore);

// Blog Management
router.get('/blogs', adminBlogController.index);
router.get('/blogs/create', adminBlogController.create);
router.post('/blogs', uploadMiddleware.single('image'), adminBlogController.store);
router.get('/blogs/:id/edit', adminBlogController.edit);
router.post('/blogs/:id/update', uploadMiddleware.single('image'), adminBlogController.update);
router.post('/blogs/:id/delete', adminBlogController.destroy);
router.post('/blogs/:id/restore', superAdminAuth, adminBlogController.restore);

// Yükleme hataları (boyut, tür) hata sayfası yerine forma uyarıyla dönsün
router.use(handleUploadError);

module.exports = router;