// src/middleware/adminAuth.js

const SESSION_COOKIE = 'mobilya.sid';

const adminAuth = (req, res, next) => {
    // Login ve public sayfalar için auth bypass
    const publicPaths = ['/admin/login', '/admin/forgot-password'];
    if (publicPaths.includes(req.path)) {
        return next();
    }

    if (req.session && req.session.admin) {
        return next();
    }

    // AJAX istekleri yönlendirme yerine 401 alsın
    if (req.xhr || req.headers.accept?.includes('application/json')) {
        return res.status(401).json({ success: false, message: 'Admin girişi gerekli' });
    }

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
            admin: req.session.admin
        });
    }

    next();
};

module.exports = { adminAuth, superAdminAuth, SESSION_COOKIE };
