// src/controllers/admin/settingsController.js
const { Settings, Logs } = require('../../models');
const path = require('path');
const fs = require('fs');

const adminSettingsController = {
    // Settings sayfası
    index: async (req, res) => {
        try {
            // Tüm ayarları çek
            const settingsArray = await Settings.findAll();

            // Ayarları key-value objesine çevir
            const settings = {};
            settingsArray.forEach(setting => {
                settings[setting.key] = setting.value;
            });

            // Success/error mesajları
            let success = null;
            let error = null;

            if (req.query.success) {
                success = req.query.success;
            }
            if (req.query.error) {
                if (req.query.error === 'pdf_size') {
                    error = 'PDF dosyası çok büyük! Maksimum 50MB yükleyebilirsiniz.';
                } else if (req.query.error === 'file_size') {
                    error = 'Resim dosyası çok büyük! Maksimum 10MB yükleyebilirsiniz.';
                } else {
                    error = 'Ayarlar güncellenirken hata oluştu';
                }
            }

            res.render('admin/settings/index', {
                title: 'Site Ayarları',
                layout: 'admin/layout',
                currentPage: 'settings',
                settings,
                success,
                error,
                admin: req.session.admin
            });

        } catch (error) {
            console.error('Admin settings index error:', error);
            res.status(500).render('admin/error', {
                title: 'Hata',
                layout: 'admin/layout',
                currentPage: 'settings',
                message: 'Ayarlar yüklenirken hata oluştu',
                admin: req.session.admin
            });
        }
    },

    update: async (req, res) => {
        try {
            const {
                site_name,
                site_description,
                site_keywords,
                contact_email,
                contact_phone,
                contact_address,
                google_maps_iframe,
                working_hours,
                about_us,
                social_facebook,
                social_instagram,
                social_twitter,
                social_linkedin,
                maintenance_mode
            } = req.body;

            // HTML etiketlerini temizle
            let cleanAboutUs = about_us || '';
            cleanAboutUs = cleanAboutUs
                .replace(/&lt;/g, '<')
                .replace(/&gt;/g, '>')
                .replace(/&amp;/g, '&')
                .replace(/&quot;/g, '"')
                .replace(/&#39;/g, "'");
            cleanAboutUs = cleanAboutUs.replace(/<[^>]*>/g, '').trim();

            // Ayarları güncelle
            const settingsToUpdate = {
                site_name,
                site_description,
                site_keywords,
                contact_email,
                contact_phone,
                contact_address,
                google_maps_iframe,
                working_hours,
                about_us: cleanAboutUs,
                social_facebook,
                social_instagram,
                social_twitter,
                social_linkedin,
                maintenance_mode: maintenance_mode === 'on' ? 'true' : 'false'
            };

            for (const [key, value] of Object.entries(settingsToUpdate)) {
                if (value !== undefined) {
                    await Settings.upsert({
                        key,
                        value: value || ''
                    });
                }
            }

            // Dosya yüklemeleri
            if (req.files) {
                // Site Logo
                if (req.files.site_logo && req.files.site_logo.length > 0) {
                    const logoPath = `/uploads/settings/${req.files.site_logo[0].filename}`;
                    const oldLogo = await Settings.findOne({ where: { key: 'site_logo' } });
                    if (oldLogo && oldLogo.value) {
                        const oldLogoPath = path.join(__dirname, '../../public', oldLogo.value);
                        if (fs.existsSync(oldLogoPath)) {
                            fs.unlinkSync(oldLogoPath);
                        }
                    }
                    await Settings.upsert({
                        key: 'site_logo',
                        value: logoPath
                    });
                }

                // Favicon
                if (req.files.site_favicon && req.files.site_favicon.length > 0) {
                    const faviconPath = `/uploads/settings/${req.files.site_favicon[0].filename}`;
                    const oldFavicon = await Settings.findOne({ where: { key: 'site_favicon' } });
                    if (oldFavicon && oldFavicon.value) {
                        const oldFaviconPath = path.join(__dirname, '../../public', oldFavicon.value);
                        if (fs.existsSync(oldFaviconPath)) {
                            fs.unlinkSync(oldFaviconPath);
                        }
                    }
                    await Settings.upsert({
                        key: 'site_favicon',
                        value: faviconPath
                    });
                }

                // Default Product Image
                if (req.files.default_product_image && req.files.default_product_image.length > 0) {
                    const imagePath = `/uploads/settings/${req.files.default_product_image[0].filename}`;
                    const oldImage = await Settings.findOne({ where: { key: 'default_product_image' } });
                    if (oldImage && oldImage.value) {
                        const oldImagePath = path.join(__dirname, '../../public', oldImage.value);
                        if (fs.existsSync(oldImagePath)) {
                            fs.unlinkSync(oldImagePath);
                        }
                    }
                    await Settings.upsert({
                        key: 'default_product_image',
                        value: imagePath
                    });
                }

                // Home Background
                if (req.files.home_background && req.files.home_background.length > 0) {
                    const bgPath = `/uploads/settings/${req.files.home_background[0].filename}`;
                    const oldBg = await Settings.findOne({ where: { key: 'home_background' } });
                    if (oldBg && oldBg.value) {
                        const oldBgPath = path.join(__dirname, '../../public', oldBg.value);
                        if (fs.existsSync(oldBgPath)) {
                            fs.unlinkSync(oldBgPath);
                        }
                    }
                    await Settings.upsert({
                        key: 'home_background',
                        value: bgPath
                    });
                }

                // ✅ Hakkımızda Görseli
                if (req.files.about_image && req.files.about_image.length > 0) {
                    const aboutImagePath = `/uploads/settings/${req.files.about_image[0].filename}`;
                    const oldAboutImage = await Settings.findOne({ where: { key: 'about_image' } });
                    if (oldAboutImage && oldAboutImage.value) {
                        const oldAboutImagePath = path.join(__dirname, '../../public', oldAboutImage.value);
                        if (fs.existsSync(oldAboutImagePath)) {
                            fs.unlinkSync(oldAboutImagePath);
                        }
                    }
                    await Settings.upsert({
                        key: 'about_image',
                        value: aboutImagePath
                    });
                }

                // Katalog PDF
                if (req.files.catalog_pdf && req.files.catalog_pdf.length > 0) {
                    const pdfPath = `/uploads/settings/${req.files.catalog_pdf[0].filename}`;
                    const oldPdf = await Settings.findOne({ where: { key: 'catalog_pdf' } });
                    if (oldPdf && oldPdf.value) {
                        const oldPdfPath = path.join(__dirname, '../../public', oldPdf.value);
                        if (fs.existsSync(oldPdfPath)) {
                            fs.unlinkSync(oldPdfPath);
                        }
                    }
                    await Settings.upsert({
                        key: 'catalog_pdf',
                        value: pdfPath
                    });
                }
            }

            // Log kaydı
            await Logs.logAction(Logs.ACTIONS.UPDATE, 'settings', null, null, settingsToUpdate, req);

            res.redirect('/admin/settings?success=' + encodeURIComponent('Ayarlar başarıyla güncellendi!'));

        } catch (error) {
            console.error('Admin settings update error:', error);

            // Multer hatalarını yakala
            if (error.code === 'LIMIT_FILE_SIZE') {
                if (error.field === 'catalog_pdf') {
                    return res.redirect('/admin/settings?error=pdf_size');
                } else {
                    return res.redirect('/admin/settings?error=file_size');
                }
            }

            res.redirect('/admin/settings?error=update');
        }
    }
};

module.exports = adminSettingsController;