// src/controllers/admin/referenceController.js
const { Reference } = require('../../models');
const fs = require('fs');
const path = require('path');

const referenceController = {
    // Referans listesi
    index: async (req, res) => {
        try {
            const showDeleted = req.query.showDeleted === '1';

            const references = await Reference.findAll({
                where: showDeleted ? {} : { visible: true },
                order: [['order', 'ASC'], ['createdAt', 'DESC']]
            });

            res.render('admin/references/index', {
                currentPage: 'references',
                layout: 'admin/layout',
                references,
                showDeleted
            });
        } catch (error) {
            console.error('Referans listesi hatası:', error);
            res.redirect('/admin/dashboard');
        }
    },

    // Yeni referans formu
    create: (req, res) => {
        res.render('admin/references/create', {
            title: 'Yeni Referans Ekle',
            layout: 'admin/layout',
            currentPage: 'references'
        });
    },

    // Yeni referans kaydet
    store: async (req, res) => {
        try {
            const { name, order, is_active } = req.body;

            const image = req.file ? `/uploads/references/${req.file.filename}` : null;
            const orderValue = order && !isNaN(order) ? parseInt(order) : 0;

            await Reference.create({
                name: name.trim(),
                order: orderValue,
                image: image,
                is_active: is_active === 'on',
                visible: true
            });

            res.redirect('/admin/references');
        } catch (error) {
            console.error('Referans kaydetme hatası:', error);
            res.redirect('/admin/references/create');
        }
    },

    // Referans düzenleme formu
    edit: async (req, res) => {
        try {
            const reference = await Reference.findByPk(req.params.id);
            if (!reference) {
                return res.redirect('/admin/references');
            }

            res.render('admin/references/edit', {
                title: 'Referans Düzenle',
                layout: 'admin/layout',
                currentPage: 'references',
                reference
            });
        } catch (error) {
            console.error('Referans düzenleme hatası:', error);
            res.redirect('/admin/references');
        }
    },

    // Referans güncelle
    update: async (req, res) => {
        try {
            const reference = await Reference.findByPk(req.params.id);
            if (!reference) {
                return res.redirect('/admin/references');
            }

            const { name, order, is_active } = req.body;

            let newImage = reference.image;
            if (req.file) {
                newImage = `/uploads/references/${req.file.filename}`;

                if (reference.image) {
                    const oldImagePath = path.join(__dirname, '../../public', reference.image);
                    if (fs.existsSync(oldImagePath)) {
                        fs.unlinkSync(oldImagePath);
                    }
                }
            }

            const orderValue = order && !isNaN(order) ? parseInt(order) : reference.order;

            await reference.update({
                name: name.trim(),
                order: orderValue,
                image: newImage,
                is_active: is_active === 'on'
            });

            res.redirect('/admin/references');
        } catch (error) {
            console.error('Referans güncelleme hatası:', error);
            res.redirect(`/admin/references/${req.params.id}/edit`);
        }
    },

    // Referansı sil (gizle)
    destroy: async (req, res) => {
        try {
            const reference = await Reference.findByPk(req.params.id);
            if (!reference) {
                return res.redirect('/admin/references');
            }

            await reference.update({ visible: false });
            res.redirect('/admin/references');
        } catch (error) {
            console.error('Referans silme hatası:', error);
            res.redirect('/admin/references');
        }
    },

    // Referansı geri yükle
    restore: async (req, res) => {
        try {
            const reference = await Reference.findByPk(req.params.id);
            if (!reference) {
                return res.redirect('/admin/references');
            }

            await reference.update({ visible: true });
            res.redirect('/admin/references?showDeleted=1');
        } catch (error) {
            console.error('Referans geri yükleme hatası:', error);
            res.redirect('/admin/references?showDeleted=1');
        }
    }
};

module.exports = referenceController;