// src/controllers/admin/referenceController.js
const { Reference } = require('../../models');
const fs = require('fs');
const path = require('path');

const referenceController = {
    // 🔹 Referans listesi
    index: async (req, res) => {
        try {
            const references = await Reference.findAll({
                order: [['order', 'ASC']]
            });
            const showDeleted = req.query.showDeleted === '1';

            res.render('admin/references/index', {
                currentPage: 'references',
                layout: 'admin/layout',
                references,
                showDeleted,
            });
        } catch (error) {
            console.error('❌ Referans listelenirken hata:', error);
            req.flash('error', 'Referanslar yüklenirken bir hata oluştu');
            res.redirect('/admin/dashboard');
        }
    },

    // 🔹 Yeni referans formu
    create: (req, res) => {
        res.render('admin/references/create', {
            title: 'Yeni Referans Ekle',
            layout: 'admin/layout',
            currentPage: 'references'
        });
    },

    // 🔹 Yeni referans kaydet
    store: async (req, res) => {
        try {
            const { name, order, is_active } = req.body;
            const image = req.file ? `/uploads/${req.file.filename}` : null;

            await Reference.create({
                name,
                order,
                image,
                is_active: is_active === 'on',
                visible: true
            });

            req.flash('success', 'Referans başarıyla eklendi');
            res.redirect('/admin/references');
        } catch (error) {
            console.error('❌ Referans eklenirken hata:', error);
            req.flash('error', 'Referans eklenirken bir hata oluştu');
            res.redirect('/admin/references');
        }
    },

    // 🔹 Referans düzenleme formu
    edit: async (req, res) => {
        try {
            const reference = await Reference.findByPk(req.params.id);
            if (!reference) {
                req.flash('error', 'Referans bulunamadı');
                return res.redirect('/admin/references');
            }

            res.render('admin/references/edit', {
                title: 'Referans Düzenle',
                layout: 'admin/layout',
                currentPage: 'references',
                reference
            });
        } catch (error) {
            console.error('❌ Referans düzenleme sayfası hatası:', error);
            req.flash('error', 'Bir hata oluştu');
            res.redirect('/admin/references');
        }
    },

    // 🔹 Referans güncelle
    update: async (req, res) => {
        try {
            const reference = await Reference.findByPk(req.params.id);
            if (!reference) {
                req.flash('error', 'Referans bulunamadı');
                return res.redirect('/admin/references');
            }

            const { name, order, is_active } = req.body;
            const image = req.file ? `/uploads/${req.file.filename}` : reference.image;

            // Eski resmi sil
            if (req.file && reference.image && fs.existsSync(path.join('public', reference.image))) {
                fs.unlinkSync(path.join('public', reference.image));
            }

            await reference.update({
                name,
                order,
                image,
                is_active: is_active === 'on'
            });

            req.flash('success', 'Referans başarıyla güncellendi');
            res.redirect('/admin/references');
        } catch (error) {
            console.error('❌ Referans güncellenirken hata:', error);
            req.flash('error', 'Referans güncellenirken bir hata oluştu');
            res.redirect('/admin/references');
        }
    },

    // 🔹 Referansı görünmez (silinmiş gibi) yap
    destroy: async (req, res) => {
        try {
            const reference = await Reference.findByPk(req.params.id);
            if (!reference) {
                req.flash('error', 'Referans bulunamadı');
                return res.redirect('/admin/references');
            }

            await reference.update({ visible: false });
            req.flash('success', 'Referans başarıyla gizlendi');
            res.redirect('/admin/references');
        } catch (error) {
            console.error('❌ Referans silinirken hata:', error);
            req.flash('error', 'Referans silinirken bir hata oluştu');
            res.redirect('/admin/references');
        }
    },

    // 🔹 Silinen referansı geri yükle
    restore: async (req, res) => {
        try {
            const reference = await Reference.findByPk(req.params.id);
            if (!reference) {
                req.flash('error', 'Referans bulunamadı');
                return res.redirect('/admin/references');
            }

            await reference.update({ visible: true });
            req.flash('success', 'Referans başarıyla geri yüklendi');
            res.redirect('/admin/references');
        } catch (error) {
            console.error('❌ Referans geri yüklenirken hata:', error);
            req.flash('error', 'Referans geri yüklenirken bir hata oluştu');
            res.redirect('/admin/references');
        }
    }
};

module.exports = referenceController;
