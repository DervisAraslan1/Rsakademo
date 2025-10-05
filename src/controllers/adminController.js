// src/controllers/adminController.js
const { Product, Category, Slider, Settings, Logs, User } = require('../models');
const { Op } = require('sequelize');
const bcrypt = require('bcryptjs');

const adminController = {
    // Login sayfası
    loginPage: async (req, res) => {
        if (req.session.admin) {
            return res.redirect('/admin/dashboard');
        }

        // Settings'i al
        const settingsArray = await Settings.findAll();
        const settings = {};
        settingsArray.forEach(setting => {
            settings[setting.key] = setting.value;
        });

        res.render('admin/login', {
            title: 'Admin Giriş',
            layout: false,
            settings,
            error: req.query.error
        });
    },

    login: async (req, res) => {
        try {
            const { username, password } = req.body;

            const user = await User.findOne({
                where: {
                    username: username,
                    role: {
                        [Op.in]: ['super_admin', 'admin', 'editor']
                    },
                    is_active: true
                }
            });

            if (!user) {
                console.log('❌ Kullanıcı bulunamadı:', username);
                return res.redirect('/admin/login?error=invalid');
            }

            const isValidPassword = await bcrypt.compare(password, user.password);
            if (!isValidPassword) {
                console.log('❌ Yanlış şifre:', username);
                return res.redirect('/admin/login?error=invalid');
            }

            // Session'a kaydet
            req.session.admin = {
                id: user.id,
                username: user.username,
                email: user.email,
                role: user.role,
                full_name: user.full_name,
                loginTime: new Date()
            };

            req.session.save(async (err) => {
                if (err) {
                    console.error('❌ Session kaydetme hatası:', err);
                    return res.redirect('/admin/login?error=session');
                }

                try {
                    await user.update({ last_login: new Date() });

                    await Logs.logAction(
                        Logs.ACTIONS.LOGIN,
                        'users',
                        user.id,
                        null,
                        { username: user.username, role: user.role },
                        req
                    );

                    console.log('✅ Başarılı giriş:', user.username);
                    return res.redirect('/admin/dashboard');
                } catch (logError) {
                    console.error('⚠️ Log kaydetme hatası:', logError);
                    return res.redirect('/admin/dashboard');
                }
            });

        } catch (error) {
            console.error('❌ Admin login error:', error);
            res.redirect('/admin/login?error=server');
        }
    },

    // Logout
    logout: async (req, res) => {
        try {
            if (req.session.admin) {
                const adminData = { ...req.session.admin };

                await Logs.logAction(
                    Logs.ACTIONS.LOGOUT,
                    'users',
                    adminData.id,
                    null,
                    { username: adminData.username },
                    req
                );

                req.session.destroy((err) => {
                    if (err) {
                        console.error('Logout error:', err);
                    }
                    res.clearCookie('connect.sid');
                    res.redirect('/admin/login');
                });
            } else {
                res.redirect('/admin/login');
            }
        } catch (error) {
            console.error('Admin logout error:', error);
            res.redirect('/admin/login');
        }
    },

    dashboard: async (req, res) => {
        try {
            const totalProducts = await Product.count({ where: { visible: 1 } });
            const totalCategories = await Category.count({ where: { visible: 1 } });
            const featuredProducts = await Product.count({
                where: { visible: 1, featured: 1 }
            });

            const weekStart = new Date();
            weekStart.setDate(weekStart.getDate() - weekStart.getDay());
            weekStart.setHours(0, 0, 0, 0);

            const weeklyNewProducts = await Product.count({
                where: {
                    createdAt: {
                        [Op.gte]: weekStart
                    }
                }
            });

            // Admin kullanıcı adını kullan
            const currentUsername = req.session.admin.username;

            const weeklyUpdates = await Logs.count({
                where: {
                    action: Logs.ACTIONS.UPDATE,
                    admin_user: currentUsername, // username ile filtrele
                    createdAt: {
                        [Op.gte]: weekStart
                    }
                }
            });

            // Sadece kendi loglarını getir
            const recentLogs = await Logs.findAll({
                limit: 10,
                order: [['createdAt', 'DESC']],
                where: {
                    admin_user: currentUsername, // username ile filtrele
                    action: {
                        [Op.in]: [
                            Logs.ACTIONS.CREATE,
                            Logs.ACTIONS.UPDATE,
                            Logs.ACTIONS.DELETE
                        ]
                    }
                }
            });

            const settingsArray = await Settings.findAll();
            const settings = {};
            settingsArray.forEach(setting => {
                settings[setting.key] = setting.value;
            });

            const monthlyViews = await Settings.getSetting('monthly_visits', '0');

            res.render('admin/dashboard', {
                title: `Dashboard - ${settings.site_name || 'Mobilya Dünyası'} Admin`,
                layout: 'admin/layout',
                currentPage: 'dashboard',
                admin: req.session.admin,
                settings,
                stats: {
                    totalProducts,
                    totalCategories,
                    featuredProducts,
                    weeklyNewProducts,
                    weeklyUpdates,
                    monthlyViews: parseInt(monthlyViews)
                },
                recentLogs
            });

        } catch (error) {
            console.error('Admin dashboard error:', error);
            res.status(500).send('Dashboard yüklenirken hata oluştu');
        }
    }
};

module.exports = adminController;