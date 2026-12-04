// src/controllers/admin/accountController.js - Giriş yapan adminin kendi şifresi
const bcrypt = require('bcryptjs');
const { User, Logs } = require('../../models');
const { newPasswordError } = require('../../utils/password');

// Girişten sonraki bu süre içinde mevcut şifre tekrar sorulmaz (az önce girildi)
const FRESH_LOGIN_MS = 10 * 60 * 1000;

const accountController = {
    changePassword: async (req, res) => {
        try {
            const admin = req.session.admin;
            const str = v => (typeof v === 'string' ? v : '');
            const current = str(req.body.current_password);
            const next = str(req.body.new_password);
            const repeat = str(req.body.new_password_repeat);

            const user = await User.findByPk(admin.id);
            if (!user || !user.is_active) return res.status(401).json({ success: false, message: 'Oturum geçersiz, tekrar giriş yapın' });

            const fresh = admin.authAt && Date.now() - admin.authAt < FRESH_LOGIN_MS;
            if (!fresh && !(await bcrypt.compare(current, user.password))) {
                return res.status(400).json({ success: false, field: 'current_password', message: 'Mevcut şifre yanlış' });
            }
            if (next !== repeat) return res.status(400).json({ success: false, field: 'new_password_repeat', message: 'Yeni şifreler aynı değil' });
            const problem = newPasswordError(next, user.username);
            if (problem) return res.status(400).json({ success: false, field: 'new_password', message: problem });
            if (await bcrypt.compare(next, user.password)) return res.status(400).json({ success: false, field: 'new_password', message: 'Yeni şifre eskisiyle aynı olamaz' });

            await user.update({ password: await bcrypt.hash(next, 12) });
            await Logs.logAction(Logs.ACTIONS.UPDATE, 'users', user.id, null, { username: user.username, change: 'şifre değiştirildi' }, req).catch(() => {});

            req.session.admin = { ...admin, weakPassword: false, passwordPromptDismissed: true };
            req.session.save(() => res.json({ success: true, message: 'Şifreniz değiştirildi' }));
        } catch (error) {
            console.error('Password change error:', error);
            res.status(500).json({ success: false, message: 'Şifre değiştirilirken hata oluştu' });
        }
    },

    // "Şimdilik kalsın": bu oturumda tekrar sorma (bir sonraki girişte yine sorulur)
    dismissPrompt: (req, res) => {
        req.session.admin = { ...req.session.admin, passwordPromptDismissed: true };
        req.session.save(() => res.json({ success: true }));
    }
};

module.exports = accountController;
