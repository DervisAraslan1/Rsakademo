// src/controllers/admin/blogController.js
const path = require('path');
const fs = require('fs');
const { Blog, Logs } = require('../../models');
const { Op } = require('sequelize');

const adminBlogController = {
    // Blog listesi
    index: async (req, res) => {
        try {
            const page = parseInt(req.query.page) || 1;
            const limit = 20;
            const offset = (page - 1) * limit;
            const search = req.query.search || '';
            const showDeleted = req.query.showDeleted === '1';

            let whereCondition = {};
            if (req.session.admin.role === 'super_admin' && showDeleted) {
                whereCondition.visible = 0;
            } else {
                whereCondition.visible = 1;
            }

            if (search) {
                whereCondition.title = { [Op.like]: `%${search}%` };
            }

            const { count, rows: blogs } = await Blog.findAndCountAll({
                where: whereCondition,
                limit,
                offset,
                order: [['createdAt', 'DESC']]
            });

            const totalPages = Math.ceil(count / limit);

            let success = null;
            let error = null;

            if (req.query.success) {
                success = req.query.success;
            }
            if (req.query.error) {
                const errors = {
                    'notfound': 'Blog bulunamadı',
                    'delete': 'Blog silinirken hata oluştu',
                    'create': 'Blog oluşturulurken hata oluştu',
                    'update': 'Blog güncellenirken hata oluştu',
                    'restore': 'Blog geri yüklenirken hata oluştu'
                };
                error = errors[req.query.error] || 'Bir hata oluştu';
            }

            res.render('admin/blogs/index', {
                title: 'Blog Yönetimi',
                layout: 'admin/layout',
                currentPage: 'blogs',
                blogs,
                search,
                showDeleted,
                pagination: {
                    currentPage: page,
                    totalPages,
                    hasNext: page < totalPages,
                    hasPrev: page > 1
                },
                success,
                error,
                admin: req.session.admin
            });

        } catch (error) {
            console.error('Admin blogs index error:', error);
            res.status(500).send('Bloglar yüklenirken hata oluştu');
        }
    },

    // Blog ekleme sayfası
    create: async (req, res) => {
        try {
            res.render('admin/blogs/create', {
                title: 'Yeni Blog Ekle',
                layout: 'admin/layout',
                currentPage: 'blogs',
                admin: req.session.admin
            });

        } catch (error) {
            console.error('Admin blog create page error:', error);
            res.status(500).render('admin/error', {
                title: 'Hata',
                layout: 'admin/layout',
                currentPage: 'blogs',
                message: 'Sayfa yüklenirken hata oluştu',
                admin: req.session.admin
            });
        }
    },

    // Blog kaydetme
    store: async (req, res) => {
        try {
            const { title, short_description, content, author, active, published_at } = req.body;

            // Slug oluştur
            let slug = title.toLowerCase()
                .replace(/ş/g, 's')
                .replace(/ğ/g, 'g')
                .replace(/ü/g, 'u')
                .replace(/ö/g, 'o')
                .replace(/ı/g, 'i')
                .replace(/ç/g, 'c')
                .replace(/[^a-z0-9]/g, '-')
                .replace(/-+/g, '-')
                .replace(/^-|-$/g, '');

            // Slug kontrolü
            const existingBlog = await Blog.findOne({
                where: { slug: slug, visible: 1 }
            });

            if (existingBlog) {
                let counter = 2;
                let tempSlug = `${slug}-${counter}`;
                while (await Blog.findOne({ where: { slug: tempSlug, visible: 1 } })) {
                    counter++;
                    tempSlug = `${slug}-${counter}`;
                }
                slug = tempSlug;
            }

            // Görsel işle
            let image = null;
            if (req.file) {
                image = `/uploads/blogs/${req.file.filename}`;
            }

            // Blog oluştur
            const blog = await Blog.create({
                title,
                slug,
                short_description,
                content,
                image,
                author: author || req.session.admin.username,
                active: active === 'on' ? 1 : 0,
                published_at: published_at || new Date()
            });

            // Log kaydı
            await Logs.logAction(Logs.ACTIONS.CREATE, 'blogs', blog.id, null, blog.toJSON(), req);

            res.redirect('/admin/blogs?success=' + encodeURIComponent('Blog başarıyla eklendi!'));

        } catch (error) {
            console.error('Admin blog store error:', error);
            res.redirect('/admin/blogs/create?error=create');
        }
    },

    // Blog düzenleme sayfası
    edit: async (req, res) => {
        try {
            const blogId = req.params.id;

            const blog = await Blog.findByPk(blogId);

            if (!blog) {
                return res.redirect('/admin/blogs?error=notfound');
            }

            res.render('admin/blogs/edit', {
                title: `Blog Düzenle - ${blog.title}`,
                layout: 'admin/layout',
                currentPage: 'blogs',
                blog,
                admin: req.session.admin
            });

        } catch (error) {
            console.error('Admin blog edit error:', error);
            res.redirect('/admin/blogs?error=notfound');
        }
    },

    // Blog güncelleme
    update: async (req, res) => {
        try {
            const blogId = req.params.id;
            const { title, short_description, content, author, active, published_at } = req.body;

            const blog = await Blog.findByPk(blogId);
            if (!blog) {
                return res.redirect('/admin/blogs?error=notfound');
            }

            const oldValues = blog.toJSON();

            // Slug güncelle
            let slug = title.toLowerCase()
                .replace(/ş/g, 's')
                .replace(/ğ/g, 'g')
                .replace(/ü/g, 'u')
                .replace(/ö/g, 'o')
                .replace(/ı/g, 'i')
                .replace(/ç/g, 'c')
                .replace(/[^a-z0-9]/g, '-')
                .replace(/-+/g, '-')
                .replace(/^-|-$/g, '');

            // Slug kontrolü
            const existingBlog = await Blog.findOne({
                where: {
                    slug: slug,
                    visible: 1,
                    id: { [Op.ne]: blogId }
                }
            });

            if (existingBlog) {
                let counter = 2;
                let tempSlug = `${slug}-${counter}`;
                while (await Blog.findOne({
                    where: {
                        slug: tempSlug,
                        visible: 1,
                        id: { [Op.ne]: blogId }
                    }
                })) {
                    counter++;
                    tempSlug = `${slug}-${counter}`;
                }
                slug = tempSlug;
            }

            // Görsel güncelle
            let image = blog.image;
            if (req.file) {
                // Eski görseli sil
                if (blog.image) {
                    const oldImagePath = path.join(__dirname, '../../public', blog.image);
                    if (fs.existsSync(oldImagePath)) {
                        fs.unlinkSync(oldImagePath);
                    }
                }
                image = `/uploads/blogs/${req.file.filename}`;
            }

            // Blog güncelle
            await blog.update({
                title,
                slug,
                short_description,
                content,
                image,
                author: author || blog.author,
                active: active === 'on' ? 1 : 0,
                published_at: published_at || blog.published_at
            });

            // Log kaydı
            await Logs.logAction(Logs.ACTIONS.UPDATE, 'blogs', blog.id, oldValues, blog.toJSON(), req);

            res.redirect('/admin/blogs?success=' + encodeURIComponent('Blog başarıyla güncellendi!'));

        } catch (error) {
            console.error('Admin blog update error:', error);
            res.redirect(`/admin/blogs/${req.params.id}/edit?error=update`);
        }
    },

    // Blog silme (soft delete)
    destroy: async (req, res) => {
        try {
            const blogId = req.params.id;

            const blog = await Blog.findByPk(blogId);
            if (!blog) {
                return res.redirect('/admin/blogs?error=notfound');
            }

            const oldValues = blog.toJSON();

            // Soft delete
            await blog.update({ visible: 0 });

            // Log kaydı
            await Logs.logAction(Logs.ACTIONS.DELETE, 'blogs', blog.id, oldValues, { visible: 0 }, req);

            res.redirect('/admin/blogs?success=' + encodeURIComponent('Blog başarıyla silindi!'));

        } catch (error) {
            console.error('Admin blog destroy error:', error);
            res.redirect('/admin/blogs?error=delete');
        }
    },

    // Blog geri yükleme
    restore: async (req, res) => {
        try {
            const blogId = req.params.id;

            const blog = await Blog.findByPk(blogId);
            if (!blog) {
                return res.redirect('/admin/blogs?error=notfound');
            }

            const oldValues = blog.toJSON();

            await blog.update({ visible: 1 });

            await Logs.logAction(Logs.ACTIONS.RESTORE, 'blogs', blog.id, oldValues, { visible: 1 }, req);

            res.redirect('/admin/blogs?success=' + encodeURIComponent('Blog başarıyla geri yüklendi!'));

        } catch (error) {
            console.error('Admin blog restore error:', error);
            res.redirect('/admin/blogs?error=restore');
        }
    }
};

module.exports = adminBlogController;