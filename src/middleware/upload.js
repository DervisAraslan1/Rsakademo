const multer = require('multer');
const path = require('path');
const fs = require('fs');

// PKG ile paketlenmişse dosyalar çalıştırılabilir dosyanın yanındaki public/uploads'a yazılır
const isPackaged = typeof process.pkg !== 'undefined';

const getUploadsRoot = () => (isPackaged
    ? path.join(path.dirname(process.execPath), 'public', 'uploads')
    : path.join(__dirname, '..', '..', 'public', 'uploads'));

const ensureDirectoryExists = (dirPath) => {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
};

// Alan adına göre alt klasör
const folderFor = (req, file) => {
    const f = file.fieldname;
    if (f.startsWith('site_') || f.startsWith('default_') || f.startsWith('home_') || f.startsWith('about_') || f === 'catalog_pdf') return 'settings';
    if (f === 'images' || f.includes('product')) return 'products';
    if (f.includes('slider') || (f === 'image' && req.path.includes('sliders'))) return 'sliders';
    if (f === 'image' && req.path.includes('categories')) return 'categories';
    if (f === 'image' && req.path.includes('references')) return 'references';
    if (f === 'image' && req.path.includes('blogs')) return 'blogs';
    return 'misc';
};

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadPath = path.join(getUploadsRoot(), folderFor(req, file));
        ensureDirectoryExists(uploadPath);
        cb(null, uploadPath);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
    }
});

// SVG kabul edilmiyor: içine JavaScript gömülebilir ve açıldığında çalışır
const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.ico'];
const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/x-icon', 'image/vnd.microsoft.icon'];

const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();

    if (file.fieldname === 'catalog_pdf') {
        return ext === '.pdf' && file.mimetype === 'application/pdf'
            ? cb(null, true)
            : cb(new Error('Katalog için sadece PDF dosyaları yüklenebilir!'), false);
    }

    if (IMAGE_EXTS.includes(ext) && IMAGE_MIMES.includes(file.mimetype)) {
        return cb(null, true);
    }
    cb(new Error('Sadece resim dosyaları yüklenebilir (JPG, PNG, GIF, WEBP, ICO)!'), false);
};

const upload = multer({
    storage,
    limits: {
        // Katalog PDF'i büyük olabiliyor (mevcut olan 56 MB); multer alan başına ayrı sınır desteklemiyor
        fileSize: 100 * 1024 * 1024,
        files: 10
    },
    fileFilter
});

// Yükleme hatasında hata sayfası yerine geldiği forma uyarıyla dön
const handleUploadError = (err, req, res, next) => {
    if (!(err instanceof multer.MulterError) && !/yüklenebilir/.test(err?.message || '')) {
        return next(err);
    }
    let code = 'upload';
    if (err.code === 'LIMIT_FILE_SIZE') code = 'file_size';
    else if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') code = 'file_count';
    else if (/PDF/.test(err.message)) code = 'invalid_pdf';
    else if (/resim/i.test(err.message)) code = 'invalid_image';

    // Sadece kendi sitemizdeki admin sayfasına geri dön
    let back = '/admin';
    try {
        const ref = new URL(req.get('Referer') || '', `http://${req.get('host')}`);
        if (ref.host === req.get('host') && ref.pathname.startsWith('/admin')) back = ref.pathname;
    } catch (e) { /* geçersiz Referer */ }
    res.redirect(`${back}?error=${code}`);
};


// Yüklenmiş bir dosyayı public yolundan ('/uploads/...') güvenle sil; uploads dışına çıkamaz
const removeUploadedFile = (publicPath) => {
    if (typeof publicPath !== 'string' || !publicPath.startsWith('/uploads/')) return;
    const root = getUploadsRoot();
    const full = path.resolve(root, '.' + publicPath.slice('/uploads'.length));
    if (!full.startsWith(root + path.sep)) return;
    try { if (fs.existsSync(full)) fs.unlinkSync(full); }
    catch (e) { console.error('Dosya silinemedi:', publicPath, e.message); }
};

module.exports = {
    uploadMiddleware: upload,
    removeUploadedFile,
    handleUploadError,
    getUploadsRoot
};
