// src/middleware/upload.js - File upload middleware
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Upload klasörlerini oluştur
const ensureDirectoryExists = (dirPath) => {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
};

// Storage configuration
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        let uploadPath = 'public/uploads/';

        // Field name'e göre klasör belirle
        if (file.fieldname.includes('site_') ||
            file.fieldname.includes('default_') ||
            file.fieldname.includes('home_') ||
            file.fieldname.includes('about_') ||
            file.fieldname === 'catalog_pdf') {
            uploadPath += 'settings/';
        } else if (file.fieldname === 'images' || file.fieldname.includes('product')) {
            uploadPath += 'products/';
        } else if (file.fieldname === 'image' && req.path.includes('categories')) {
            uploadPath += 'categories/';
        } else if (file.fieldname === 'image' && req.path.includes('references')) {
            uploadPath += 'references/';
        } else if (file.fieldname === 'image' && req.path.includes('blogs')) {
            uploadPath += 'blogs/';
        } else if (file.fieldname.includes('slider')) {
            uploadPath += 'sliders/';
        } else {
            uploadPath += 'misc/';
        }

        ensureDirectoryExists(uploadPath);
        cb(null, uploadPath);
    },
    filename: function (req, file, cb) {
        // Unique filename oluştur
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, file.fieldname + '-' + uniqueSuffix + ext);
    }
});

// File filter - PDF desteği eklendi
const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();

    // PDF dosyası kontrolü
    if (file.fieldname === 'catalog_pdf') {
        if (ext === '.pdf' && file.mimetype === 'application/pdf') {
            return cb(null, true);
        } else {
            return cb(new Error('Katalog için sadece PDF dosyaları yüklenebilir!'), false);
        }
    }

    // Resim dosyası kontrolü
    const allowedImageTypes = /jpeg|jpg|png|gif|webp|svg|ico/;
    const isValidImage = allowedImageTypes.test(ext);
    const isValidMimetype = allowedImageTypes.test(file.mimetype) ||
        file.mimetype === 'image/svg+xml' ||
        file.mimetype === 'image/x-icon';

    if (isValidImage && isValidMimetype) {
        return cb(null, true);
    } else {
        cb(new Error('Sadece resim dosyaları yüklenebilir!'), false);
    }
};

// Multer config - PDF için daha büyük limit
const upload = multer({
    storage: storage,
    limits: {
        fileSize: (req, file, cb) => {
            // PDF için 100MB, diğerleri için 10MB
            if (file && file.fieldname === 'catalog_pdf') {
                return 100 * 1024 * 1024; // 100MB
            }
            return 10 * 1024 * 1024; // 10MB
        },
        files: 10
    },
    fileFilter: fileFilter
});

// Error handler
const handleUploadError = (err, req, res, next) => {
    if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
            const isPDF = err.field === 'catalog_pdf';
            return res.redirect(`/admin/settings?error=${isPDF ? 'pdf_size' : 'file_size'}`);
        }
        if (err.code === 'LIMIT_FILE_COUNT') {
            return res.redirect('/admin/settings?error=file_count');
        }
    }

    if (err.message === 'Katalog için sadece PDF dosyaları yüklenebilir!') {
        return res.redirect('/admin/settings?error=invalid_pdf');
    }

    if (err.message === 'Sadece resim dosyaları yüklenebilir!') {
        return res.redirect('/admin/settings?error=invalid_image');
    }

    next(err);
};

module.exports = {
    uploadMiddleware: upload,
    handleUploadError
};