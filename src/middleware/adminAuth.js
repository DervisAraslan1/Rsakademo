// src/middleware/adminAuth.js

const adminAuth = (req, res, next) => {
    console.log('🔐 AdminAuth Check:', {
        path: req.path,
        sessionID: req.sessionID,
        hasSession: !!req.session,
        hasAdmin: !!req.session?.admin,
        cookies: req.headers.cookie
    });

    // Login ve public sayfalar için auth bypass
    const publicPaths = ['/admin/login', '/admin/forgot-password'];
    if (publicPaths.includes(req.path)) {
        return next();
    }

    // Session ve admin kontrolü
    if (req.session && req.session.admin) {
        console.log('✅ Admin authenticated:', req.session.admin.username);
        return next();
    }

    console.log('❌ Admin not authenticated, redirecting to login');
    res.redirect('/admin/login');
};

// Süper Admin kontrolü
const superAdminAuth = (req, res, next) => {
    if (!req.session || !req.session.admin) {
        return res.redirect('/admin/login');
    }

    if (req.session.admin.role !== 'super_admin') {
        return res.status(403).render('admin/error', {
            title: 'Yetkisiz Erişim',
            layout: 'admin/layout',
            currentPage: '',
            message: 'Bu sayfaya erişim yetkiniz yok. Sadece süper adminler bu sayfayı görüntüleyebilir.',
            admin: req.session.admin,
            error: 'Bu işlem için süper admin yetkisi gereklidir.'
        });
    }

    console.log('✅ Super Admin authenticated:', req.session.admin.username);
    next();
};

// Logout route için helper
const adminLogout = (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            console.error('Logout error:', err);
        }
        res.clearCookie('connect.sid');
        res.redirect('/admin/login');
    });
};

module.exports = { adminAuth, superAdminAuth, adminLogout };