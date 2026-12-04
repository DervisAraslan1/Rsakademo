// app.js
const path = require('path');

// pkg kontrolü
const isPackaged = typeof process.pkg !== 'undefined';

// pkg uyumlu dotenv yükleme
if (isPackaged) {
    require('dotenv').config({ path: path.join(path.dirname(process.execPath), '.env') });
} else {
    require('dotenv').config();
}

const express = require('express');
const session = require('express-session');
const morgan = require('morgan');
const cors = require('cors');
const helmet = require('helmet');
const expressLayouts = require("express-ejs-layouts");

// Database and Models
const { syncDatabase } = require('./src/models');

// Routes
const indexRoutes = require('./src/routes/index');
const productRoutes = require('./src/routes/products');
const categoryRoutes = require('./src/routes/categories');
const adminRoutes = require('./src/routes/admin');
const apiRoutes = require('./src/routes/api');
const maintenanceMode = require('./src/middleware/maintenanceMode');
const { getSettings } = require('./src/utils/settings');

const { SESSION_COOKIE } = require('./src/middleware/adminAuth');

// Initialize Express
const app = express();
const PORT = process.env.PORT || 3000;

// Proxy güveni: 'true' her istemcinin X-Forwarded-For başlığına inanır (IP taklit edilebilir).
// Varsayılan sadece aynı makinedeki proxy (nginx vb.); gerekirse .env TRUST_PROXY ile değiştirilir.
app.set('trust proxy', process.env.TRUST_PROXY || 'loopback');

app.use(expressLayouts);
app.set("layout", false);

// Layout middleware
app.use((req, res, next) => {
    if (req.path.startsWith('/admin')) {
        res.locals.layout = 'admin/layout';
    } else if (req.path === '/' || req.path.startsWith('/maintenance') || req.path.startsWith('/404') || req.path.startsWith('/error')) {
        res.locals.layout = false;
    } else {
        res.locals.layout = 'pages/partials/layout';
    }

    // Hata ve 404 sayfaları kendi başına tam HTML; hangi yoldan gelirse gelsin çerçevesiz göster
    const render = res.render.bind(res);
    res.render = (view, options, cb) => {
        if (view === 'pages/error' || view === 'pages/404') {
            if (typeof options === 'function') { cb = options; options = {}; }
            options = { ...(options || {}), layout: false };
        }
        return render(view, options, cb);
    };
    next();
});

// View Engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Security Middleware
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
}));

// CORS
app.use(cors({
    origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
    credentials: true
}));

// Body Parser
// Dosyalar multer ile gelir; JSON/form gövdesi için büyük limit gerekmez
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Static Files - pkg uyumlu
const publicPath = isPackaged
    ? path.join(path.dirname(process.execPath), 'public')
    : path.join(__dirname, 'public');

// Yüklenen dosyalar her seferinde benzersiz adla kaydedilir (zaman damgası + rastgele sayı),
// içerikleri hiç değişmez: tarayıcı 1 yıl boyunca sunucuya hiç sormadan önbellekten kullanır.
// Önce bu tanım gelmeli; genel static önce gelirse /uploads onun max-age=0 başlığıyla gidiyordu.
app.use('/uploads', express.static(path.join(publicPath, 'uploads'), {
    maxAge: '365d',
    immutable: true
}));
// Diğer statik dosyalar (adı sabit, güncellenebilir): 1 gün önbellek, sonra yeniden doğrulama
app.use(express.static(publicPath, { maxAge: '1d' }));

// Session Configuration
// Tek admin olduğu için oturumlar bellekte tutuluyor (yeniden başlatmada admin tekrar giriş yapar).
if (!process.env.SESSION_SECRET) {
    console.warn('⚠️  SESSION_SECRET tanımlı değil; her başlatmada rastgele anahtar üretiliyor.');
}
app.use(session({
    secret: process.env.SESSION_SECRET || require('crypto').randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,
    name: SESSION_COOKIE,
    cookie: {
        // HTTPS arkasında .env COOKIE_SECURE=true yapılmalı
        secure: process.env.COOKIE_SECURE === 'true',
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000,
        sameSite: 'lax',
        path: '/'
    },
    rolling: true
}));

// Logging
// Görsel/CSS/JS istekleri loglanmaz; bir sayfa onlarca satır üretiyordu
const STATIC_LOG_SKIP = /^\/(uploads|css|js|images|fonts)\/|\.(ico|png|jpe?g|webp|gif|svg|css|js|map|woff2?)$/i;
app.use(morgan(process.env.NODE_ENV === 'development' ? 'dev' : 'combined', {
    skip: (req) => STATIC_LOG_SKIP.test(req.path)
}));

// Global Middleware
app.use(async (req, res, next) => {
    try {
        const settings = await getSettings();
        res.locals.siteName = settings.site_name || 'MCC Exclusive';
        res.locals.siteDescription = settings.site_description || '';
        res.locals.currentPath = req.path;
        res.locals.isAdmin = req.path.startsWith('/admin');

        next();
    } catch (error) {
        console.error('Global middleware error:', error);
        next();
    }
});

app.use(maintenanceMode);

// Routes
app.use('/', indexRoutes);
app.use('/products', productRoutes);
app.use('/categories', categoryRoutes);
app.use('/admin', adminRoutes);
app.use('/api', apiRoutes);

// 404 Handler
app.use((req, res, next) => {
    res.status(404).render('pages/404', {
        title: '404 - Sayfa Bulunamadı',
        message: 'Aradığınız sayfa bulunamadı.'
    });
});

// Error Handler
app.use((err, req, res, next) => {
    console.error('Error:', err);

    const status = err.status || 500;
    const message = process.env.NODE_ENV === 'production'
        ? 'Bir hata oluştu'
        : err.message;

    res.status(status).render('pages/error', {
        title: `${status} - Hata`,
        message: message,
        error: process.env.NODE_ENV === 'development' ? err : {}
    });
});

// Start Server Function
const startServer = async () => {
    try {
        await syncDatabase();
        await createDefaultSettings();

        // Otomatik yedek zamanlayıcısı (ayar kapalıysa hiçbir şey yapmaz)
        require('./src/services/backup').startScheduler();

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
            console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
            console.log(`URL: http://localhost:${PORT}`);
            console.log(`Admin: http://localhost:${PORT}/admin`);
        });

    } catch (error) {
        console.error('Server start failed:', error);
        process.exit(1);
    }
};

// Default Settings Creator
const createDefaultSettings = async () => {
    try {
        const { Settings } = require('./src/models');

        const defaultSettings = [
            { key: 'site_name', value: 'MCC Exclusive', type: 'text', description: 'Site başlığı' },
            { key: 'site_description', value: '', type: 'text', description: 'Site açıklaması' },
            { key: 'contact_email', value: '', type: 'text', description: 'İletişim e-postası' },
            { key: 'contact_phone', value: '', type: 'text', description: 'İletişim telefonu' },
            { key: 'products_per_page', value: '12', type: 'number', description: 'Sayfa başına ürün sayısı' },
            { key: 'featured_products_count', value: '8', type: 'number', description: 'Öne çıkan ürün sayısı' },
            { key: 'maintenance_mode', value: 'false', type: 'boolean', description: 'Bakım modu' },
            {
                key: 'social_links', value: JSON.stringify({
                    facebook: '',
                    instagram: '',
                    twitter: '',
                    youtube: ''
                }), type: 'json', description: 'Sosyal medya linkleri'
            }
        ];

        for (const setting of defaultSettings) {
            const exists = await Settings.findOne({
                where: { key: setting.key }
            });

            if (!exists) {
                await Settings.create({
                    key: setting.key,
                    value: setting.value,
                    type: setting.type,
                    description: setting.description,
                    visible: true
                });
            }
        }


    } catch (error) {
        console.error('Default settings creation failed:', error);
    }
};

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('SIGINT received, shutting down gracefully');
    process.exit(0);
});

// Start the server
startServer();

module.exports = app;