// src/middleware/rateLimiter.js - İstek sınırlama
const rateLimit = require('express-rate-limit');

const WINDOW_15_MIN = 15 * 60 * 1000;

// Herkese açık JSON uçları (/api, /products/api) için genel sınır
const apiLimiter = rateLimit({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW) || WINDOW_15_MIN,
    max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Çok fazla istek gönderdiniz. Lütfen biraz sonra tekrar deneyin.' }
});

// İletişim formu: saatte 5 mesaj
const contactLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Çok fazla mesaj gönderdiniz. Lütfen 1 saat sonra tekrar deneyin.' }
});

// Admin girişi: 15 dakikada 5 başarısız deneme; aşılınca giriş sayfasına uyarıyla döner
const adminLoginLimiter = rateLimit({
    windowMs: WINDOW_15_MIN,
    max: 5,
    skipSuccessfulRequests: true,
    // Başarısız giriş de 302 döndüğü için "başarılı" sayılmaması gerekir: sadece panele yönlenen istek başarılıdır
    requestWasSuccessful: (req, res) => (res.getHeader('Location') || '').startsWith('/admin/dashboard'),
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
        console.warn(`Admin girişi deneme sınırı aşıldı (${req.ip})`);
        res.redirect('/admin/login?error=too_many');
    }
});

module.exports = {
    apiLimiter,
    contactLimiter,
    adminLoginLimiter
};
