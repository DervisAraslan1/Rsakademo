// Dosya: src/scripts/bulkProductImport.js veya src/controllers/admin/bulkimporter.js
// Kullanım: node [dosya_yolu] ./import_images --dry-run

const path = require('path');
const fs = require('fs');

// Proje kök dizinini bul
const findProjectRoot = () => {
    let currentDir = __dirname;
    while (currentDir !== path.parse(currentDir).root) {
        if (fs.existsSync(path.join(currentDir, 'package.json'))) {
            return currentDir;
        }
        currentDir = path.dirname(currentDir);
    }
    return process.cwd();
};

const projectRoot = findProjectRoot();
const modelsPath = path.join(projectRoot, 'src', 'models');

const { Product, Category, Logs } = require(modelsPath);
const { Op } = require('sequelize');

class BulkProductImporter {
    constructor(sourceFolder, targetFolder = 'public/uploads/products') {
        this.sourceFolder = path.isAbsolute(sourceFolder)
            ? sourceFolder
            : path.join(process.cwd(), sourceFolder);

        this.targetFolder = path.isAbsolute(targetFolder)
            ? targetFolder
            : path.join(projectRoot, targetFolder);

        this.results = {
            success: [],
            errors: [],
            skipped: [],
            categories: []
        };
        this.categoryCache = new Map();
    }

    /**
     * Dosya isminden ürün adını çıkarır
     * Örnek: "AeroBerjer1.jpg" -> "Aero Berjer"
     */
    extractProductName(filename) {
        let name = filename.replace(/\.(jpg|jpeg|png|gif|webp)$/i, '');
        name = name.replace(/\d+$/, '');
        name = name.replace(/([a-z])([A-Z])/g, '$1 $2');
        name = name.replace(/\s+/g, ' ').trim();
        return name;
    }

    /**
     * Slug oluşturur
     */
    createSlug(name) {
        return name.toLowerCase()
            .replace(/ş/g, 's')
            .replace(/ğ/g, 'g')
            .replace(/ü/g, 'u')
            .replace(/ö/g, 'o')
            .replace(/ı/g, 'i')
            .replace(/ç/g, 'c')
            .replace(/[^a-z0-9]/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, '');
    }

    /**
     * Benzersiz slug oluşturur
     */
    async generateUniqueSlug(baseName, tableName = 'products') {
        let slug = this.createSlug(baseName);
        const Model = tableName === 'products' ? Product : Category;

        const existing = await Model.findOne({
            where: { slug: slug, visible: 1 }
        });

        if (!existing) return slug;

        let counter = 2;
        let tempSlug = `${slug}-${counter}`;

        while (await Model.findOne({
            where: { slug: tempSlug, visible: 1 }
        })) {
            counter++;
            tempSlug = `${slug}-${counter}`;
        }

        return tempSlug;
    }

    /**
     * Kategori oluştur veya mevcut olanı getir
     */
    async getOrCreateCategory(categoryName) {
        if (this.categoryCache.has(categoryName)) {
            return this.categoryCache.get(categoryName);
        }

        let category = await Category.findOne({
            where: { name: categoryName, visible: 1 }
        });

        if (!category) {
            const slug = await this.generateUniqueSlug(categoryName, 'categories');

            category = await Category.create({
                name: categoryName,
                slug: slug,
                description: `${categoryName} kategorisi`,
                visible: 1
            });

            this.results.categories.push({
                name: categoryName,
                id: category.id,
                action: 'created'
            });

            console.log(`  📁 Kategori oluşturuldu: "${categoryName}"`);
        } else {
            this.results.categories.push({
                name: categoryName,
                id: category.id,
                action: 'existing'
            });
        }

        this.categoryCache.set(categoryName, category);
        return category;
    }

    /**
     * Klasör yapısını analiz et
     */
    async analyzeStructure() {
        const structure = {};
        const items = fs.readdirSync(this.sourceFolder, { withFileTypes: true });

        for (const item of items) {
            if (item.isDirectory()) {
                const categoryName = item.name;
                const categoryPath = path.join(this.sourceFolder, item.name);

                const files = fs.readdirSync(categoryPath)
                    .filter(file => /\.(jpg|jpeg|png|gif|webp)$/i.test(file));

                if (files.length > 0) {
                    structure[categoryName] = {
                        path: categoryPath,
                        products: this.groupImagesByProduct(files)
                    };
                }
            }
        }

        if (Object.keys(structure).length === 0) {
            const files = fs.readdirSync(this.sourceFolder)
                .filter(file => {
                    const filePath = path.join(this.sourceFolder, file);
                    return fs.statSync(filePath).isFile() &&
                        /\.(jpg|jpeg|png|gif|webp)$/i.test(file);
                });

            if (files.length > 0) {
                structure['Genel'] = {
                    path: this.sourceFolder,
                    products: this.groupImagesByProduct(files)
                };
            }
        }

        return structure;
    }

    /**
     * Dosyaları ürün gruplarına ayırır
     */
    groupImagesByProduct(files) {
        const groups = {};

        files.forEach(file => {
            const productName = this.extractProductName(file);
            if (!groups[productName]) {
                groups[productName] = [];
            }
            groups[productName].push(file);
        });

        return groups;
    }

    /**
     * Resmi hedef klasöre kopyalar
     */
    copyImage(sourceFile, sourcePath) {
        const ext = path.extname(sourceFile);
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const newFilename = `bulk-import-${uniqueSuffix}${ext}`;
        const targetPath = path.join(this.targetFolder, newFilename);

        if (!fs.existsSync(this.targetFolder)) {
            fs.mkdirSync(this.targetFolder, { recursive: true });
        }

        fs.copyFileSync(
            path.join(sourcePath, sourceFile),
            targetPath
        );

        return `/uploads/products/${newFilename}`;
    }

    /**
     * Tek bir ürün oluşturur
     */
    async createProduct(productName, imageFiles, sourcePath, category) {
        try {
            const slug = await this.generateUniqueSlug(productName);

            const images = imageFiles
                .sort()
                .map(file => this.copyImage(file, sourcePath));

            const product = await Product.create({
                name: productName,
                slug: slug,
                description: `${productName} ürün açıklaması`,
                images: images,
                active: 1,
                visible: 1,
                featured: 0
            });

            if (category) {
                await product.setCategories([category]);
            }

            this.results.success.push({
                name: productName,
                id: product.id,
                imageCount: images.length,
                category: category ? category.name : null
            });

            return product;

        } catch (error) {
            this.results.errors.push({
                name: productName,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Tüm ürünleri içe aktarır
     */
    async import(dryRun = false) {
        try {
            console.log('🚀 Toplu ürün içe aktarma başlatılıyor...');
            console.log(`📁 Kaynak klasör: ${this.sourceFolder}`);
            console.log(`${dryRun ? '🔍 TEST MODU (gerçek import yapılmayacak)' : '✅ GERÇEK İMPORT'}\n`);

            if (!fs.existsSync(this.sourceFolder)) {
                throw new Error(`Kaynak klasör bulunamadı: ${this.sourceFolder}`);
            }

            console.log('📂 Klasör yapısı analiz ediliyor...\n');
            const structure = await this.analyzeStructure();

            if (Object.keys(structure).length === 0) {
                throw new Error('Hiç kategori klasörü veya resim dosyası bulunamadı!');
            }

            console.log('📦 Tespit edilen yapı:\n');
            let totalProducts = 0;
            let totalImages = 0;

            for (const [categoryName, data] of Object.entries(structure)) {
                const productCount = Object.keys(data.products).length;
                const imageCount = Object.values(data.products).reduce((sum, imgs) => sum + imgs.length, 0);

                console.log(`📁 ${categoryName}`);
                console.log(`   ├─ ${productCount} ürün`);
                console.log(`   └─ ${imageCount} resim\n`);

                for (const [productName, images] of Object.entries(data.products)) {
                    console.log(`   ✓ ${productName} (${images.length} resim)`);
                    images.forEach(img => console.log(`      - ${img}`));
                    console.log('');
                }

                totalProducts += productCount;
                totalImages += imageCount;
            }

            console.log('─'.repeat(60));
            console.log(`📊 TOPLAM: ${Object.keys(structure).length} kategori, ${totalProducts} ürün, ${totalImages} resim`);
            console.log('─'.repeat(60) + '\n');

            if (dryRun) {
                console.log('🔍 TEST MODU: Hiçbir değişiklik yapılmadı.');
                return this.results;
            }

            console.log('💾 Import başlatılıyor...\n');

            for (const [categoryName, data] of Object.entries(structure)) {
                console.log(`\n📁 Kategori işleniyor: "${categoryName}"`);

                const category = await this.getOrCreateCategory(categoryName);

                for (const [productName, images] of Object.entries(data.products)) {
                    try {
                        const existingProduct = await Product.findOne({
                            where: { name: productName, visible: 1 }
                        });

                        if (existingProduct) {
                            console.log(`  ⚠️  Atlandı: "${productName}" zaten mevcut`);
                            this.results.skipped.push({
                                name: productName,
                                reason: 'Ürün zaten mevcut',
                                category: categoryName
                            });
                            continue;
                        }

                        await this.createProduct(productName, images, data.path, category);
                        console.log(`  ✅ Eklendi: "${productName}" (${images.length} resim)`);

                    } catch (error) {
                        console.log(`  ❌ Hata: "${productName}" - ${error.message}`);
                    }
                }
            }

            console.log('\n' + '='.repeat(60));
            console.log('📊 İÇE AKTARMA SONUÇLARI');
            console.log('='.repeat(60));
            console.log(`📁 Kategoriler:`);
            console.log(`   ├─ Oluşturulan: ${this.results.categories.filter(c => c.action === 'created').length}`);
            console.log(`   └─ Mevcut: ${this.results.categories.filter(c => c.action === 'existing').length}`);
            console.log(`\n📦 Ürünler:`);
            console.log(`   ├─ Başarılı: ${this.results.success.length}`);
            console.log(`   ├─ Atlanan: ${this.results.skipped.length}`);
            console.log(`   └─ Hatalı: ${this.results.errors.length}`);
            console.log('='.repeat(60) + '\n');

            if (this.results.categories.filter(c => c.action === 'created').length > 0) {
                console.log('📁 Oluşturulan Kategoriler:');
                this.results.categories
                    .filter(c => c.action === 'created')
                    .forEach(cat => {
                        const productCount = this.results.success.filter(p => p.category === cat.name).length;
                        console.log(`  ✓ ${cat.name} (${productCount} ürün)`);
                    });
                console.log('');
            }

            if (this.results.errors.length > 0) {
                console.log('❌ Hatalar:');
                this.results.errors.forEach(err => {
                    console.log(`  - ${err.name}: ${err.error}`);
                });
                console.log('');
            }

            return this.results;

        } catch (error) {
            console.error('❌ Kritik hata:', error.message);
            throw error;
        }
    }
}

// CLI kullanımı
if (require.main === module) {
    const args = process.argv.slice(2);

    if (args.length === 0 || args.includes('--help')) {
        console.log(`
📦 Toplu Ürün İçe Aktarma Botu (Kategorili Versiyon)
=====================================================

Kullanım:
  node src/controllers/admin/bulkimporter.js <kaynak_klasör> [seçenekler]
  VEYA
  node src/scripts/bulkProductImport.js <kaynak_klasör> [seçenekler]

Seçenekler:
  --dry-run          Test modu (gerçek import yapılmaz)
  --help             Bu yardım mesajını gösterir

Klasör Yapısı:
  import_images/
  ├── Koltuklar/              ← Kategori adı
  │   ├── AeroBerjer1.jpg    ← Ürün: "Aero Berjer"
  │   ├── AeroBerjer2.jpg
  │   ├── ModernKoltuk1.png  ← Ürün: "Modern Koltuk"
  │   └── ModernKoltuk2.png
  └── Masalar/                ← Kategori adı
      ├── SalonMasası1.jpg   ← Ürün: "Salon Masası"
      └── SalonMasası2.jpg

Özellikler:
  ✓ Klasör adı = Kategori adı (otomatik oluşturulur)
  ✓ Büyük harflerden önce otomatik boşluk eklenir
  ✓ Sondaki sayılar kaldırılır
  ✓ Aynı isimli dosyalar tek ürün altında birleştirilir

İsimlendirme Kuralları:
  AeroBerjer1.jpg    → "Aero Berjer"
  ModernKoltuk2.png  → "Modern Koltuk"
  SalonMasası3.jpg   → "Salon Masası"

Örnekler:
  # Test modu
  node src/controllers/admin/bulkimporter.js ./import_images --dry-run

  # Gerçek import
  node src/controllers/admin/bulkimporter.js ./import_images
        `);
        process.exit(0);
    }

    const sourceFolder = args[0];
    const dryRun = args.includes('--dry-run');

    const importer = new BulkProductImporter(sourceFolder);

    importer.import(dryRun)
        .then(() => {
            console.log('✨ İşlem tamamlandı!');
            process.exit(0);
        })
        .catch(error => {
            console.error('💥 İşlem başarısız:', error);
            process.exit(1);
        });
}

module.exports = BulkProductImporter;