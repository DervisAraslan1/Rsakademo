// Dosya: src/scripts/bulkDescriptionImport.js
// Kullanım: node src/scripts/bulkDescriptionImport.js ./aciklamalar.txt --dry-run

const fs = require('fs');
const path = require('path');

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
const { Product, Category } = require(modelsPath);
const { Op } = require('sequelize');

class BulkDescriptionImporter {
    constructor(txtFilePath) {
        this.txtFilePath = path.isAbsolute(txtFilePath)
            ? txtFilePath
            : path.join(process.cwd(), txtFilePath);

        this.results = {
            success: [],
            notFound: [],
            errors: [],
            skipped: []
        };
    }

    /**
     * TXT dosyasını parse et
     * Format:
     * KATEGORİ ADI
     * Ürün Adı
     * Açıklama...
     * (boş satır)
     * Ürün Adı 2
     * Açıklama 2...
     */
    parseTextFile(content) {
        const lines = content.split('\n').map(l => l.trim());
        const products = [];
        let currentCategory = null;
        let currentProduct = null;
        let currentDescription = [];

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];

            // Boş satır - önceki ürünü kaydet
            if (!line) {
                if (currentProduct && currentDescription.length > 0) {
                    products.push({
                        category: currentCategory,
                        name: currentProduct,
                        description: currentDescription.join(' ').trim()
                    });
                    currentProduct = null;
                    currentDescription = [];
                }
                continue;
            }

            // Kategori başlığı mı? (genelde BÜYÜK HARF)
            const isAllCaps = line === line.toUpperCase() && line.length > 3;
            const nextLineExists = i + 1 < lines.length;
            const nextLineIsProduct = nextLineExists &&
                lines[i + 1] &&
                lines[i + 1][0] === lines[i + 1][0].toUpperCase();

            if (isAllCaps && nextLineIsProduct && !currentProduct) {
                // Önceki ürünü kaydet
                if (currentProduct && currentDescription.length > 0) {
                    products.push({
                        category: currentCategory,
                        name: currentProduct,
                        description: currentDescription.join(' ').trim()
                    });
                }

                currentCategory = line;
                currentProduct = null;
                currentDescription = [];
                continue;
            }

            // Ürün adı mı? (İlk harfi büyük, kısa satır)
            if (!currentProduct && line.length < 50 && line[0] === line[0].toUpperCase()) {
                // Önceki ürünü kaydet
                if (currentProduct && currentDescription.length > 0) {
                    products.push({
                        category: currentCategory,
                        name: currentProduct,
                        description: currentDescription.join(' ').trim()
                    });
                }

                currentProduct = line;
                currentDescription = [];
                continue;
            }

            // Açıklama satırı
            if (currentProduct) {
                currentDescription.push(line);
            }
        }

        // Son ürünü kaydet
        if (currentProduct && currentDescription.length > 0) {
            products.push({
                category: currentCategory,
                name: currentProduct,
                description: currentDescription.join(' ').trim()
            });
        }

        return products;
    }

    /**
     * Ürün adını normalize et (eşleştirme için)
     */
    normalizeName(name) {
        return name
            .toLowerCase()
            .trim()
            .replace(/\s+/g, ' ')
            .replace(/[^\w\sğüşöçıİĞÜŞÖÇ]/g, '');
    }

    /**
     * Veritabanında ürünü bul
     */
    async findProduct(productName) {
        const normalized = this.normalizeName(productName);

        // 1. Tam eşleşme
        let product = await Product.findOne({
            where: {
                name: productName,
                visible: 1
            }
        });

        if (product) return product;

        // 2. Normalize edilmiş isimle ara
        const allProducts = await Product.findAll({
            where: { visible: 1 },
            attributes: ['id', 'name']
        });

        for (const p of allProducts) {
            if (this.normalizeName(p.name) === normalized) {
                return await Product.findByPk(p.id);
            }
        }

        // 3. Kısmi eşleşme (ürün adı içinde geçiyor mu?)
        for (const p of allProducts) {
            const pNorm = this.normalizeName(p.name);
            if (pNorm.includes(normalized) || normalized.includes(pNorm)) {
                return await Product.findByPk(p.id);
            }
        }

        return null;
    }

    /**
     * Açıklamaları import et
     */
    async import(dryRun = false, overwrite = false) {
        try {
            console.log('📝 Toplu açıklama import başlatılıyor...');
            console.log(`📄 Kaynak dosya: ${this.txtFilePath}`);
            console.log(`${dryRun ? '🔍 TEST MODU' : '✅ GERÇEK İMPORT'}`);
            console.log(`${overwrite ? '⚠️  MEVCUT AÇIKLAMALAR ÜZERİNE YAZILACAK' : '✓ Sadece boş açıklamalara eklenecek'}\n`);

            // Dosyayı oku
            if (!fs.existsSync(this.txtFilePath)) {
                throw new Error(`Dosya bulunamadı: ${this.txtFilePath}`);
            }

            const content = fs.readFileSync(this.txtFilePath, 'utf-8');

            // Parse et
            console.log('📂 Dosya parse ediliyor...\n');
            const products = this.parseTextFile(content);

            if (products.length === 0) {
                throw new Error('Dosyada hiç ürün bulunamadı!');
            }

            console.log(`📦 ${products.length} ürün açıklaması tespit edildi:\n`);

            // Grupla ve göster
            const byCategory = {};
            products.forEach(p => {
                const cat = p.category || 'Kategorisiz';
                if (!byCategory[cat]) byCategory[cat] = [];
                byCategory[cat].push(p);
            });

            for (const [category, items] of Object.entries(byCategory)) {
                console.log(`📁 ${category} (${items.length} ürün)`);
                items.forEach(item => {
                    const preview = item.description.substring(0, 60) + '...';
                    console.log(`   ✓ ${item.name}`);
                    console.log(`     "${preview}"`);
                });
                console.log('');
            }

            if (dryRun) {
                console.log('🔍 TEST MODU: Hiçbir değişiklik yapılmadı.');
                return this.results;
            }

            // Import işlemi
            console.log('💾 Açıklamalar ekleniyor...\n');

            for (const item of products) {
                try {
                    const product = await this.findProduct(item.name);

                    if (!product) {
                        console.log(`  ❌ Bulunamadı: "${item.name}"`);
                        this.results.notFound.push({
                            name: item.name,
                            category: item.category
                        });
                        continue;
                    }

                    // Açıklama zaten varsa ve overwrite yoksa atla
                    if (product.description && product.description.trim() && !overwrite) {
                        console.log(`  ⏭️  Atlandı: "${product.name}" (açıklama zaten mevcut)`);
                        this.results.skipped.push({
                            name: product.name,
                            id: product.id,
                            reason: 'Açıklama zaten mevcut'
                        });
                        continue;
                    }

                    // Açıklamayı güncelle
                    await product.update({
                        description: item.description
                    });

                    console.log(`  ✅ Güncellendi: "${product.name}"`);
                    this.results.success.push({
                        name: product.name,
                        id: product.id,
                        descriptionLength: item.description.length
                    });

                } catch (error) {
                    console.log(`  ❌ Hata: "${item.name}" - ${error.message}`);
                    this.results.errors.push({
                        name: item.name,
                        error: error.message
                    });
                }
            }

            // Sonuçlar
            console.log('\n' + '='.repeat(60));
            console.log('📊 İMPORT SONUÇLARI');
            console.log('='.repeat(60));
            console.log(`✅ Başarılı: ${this.results.success.length} ürün`);
            console.log(`⏭️  Atlanan: ${this.results.skipped.length} ürün`);
            console.log(`❌ Bulunamayan: ${this.results.notFound.length} ürün`);
            console.log(`❌ Hatalı: ${this.results.errors.length} ürün`);
            console.log('='.repeat(60) + '\n');

            if (this.results.notFound.length > 0) {
                console.log('❌ Bulunamayan Ürünler (veritabanında yok):');
                this.results.notFound.forEach(item => {
                    console.log(`  - ${item.name} (${item.category || 'Kategorisiz'})`);
                });
                console.log('');
            }

            if (this.results.skipped.length > 0 && !overwrite) {
                console.log('⏭️  Atlanan Ürünler (açıklama zaten var):');
                this.results.skipped.slice(0, 10).forEach(item => {
                    console.log(`  - ${item.name}`);
                });
                if (this.results.skipped.length > 10) {
                    console.log(`  ... ve ${this.results.skipped.length - 10} ürün daha`);
                }
                console.log('\n💡 Üzerine yazmak için --overwrite parametresi kullanın.\n');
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
📝 Toplu Açıklama İmport Botu
==============================

Kullanım:
  node src/scripts/bulkDescriptionImport.js <txt_dosyası> [seçenekler]

Seçenekler:
  --dry-run          Test modu (gerçek import yapılmaz)
  --overwrite        Mevcut açıklamaların üzerine yaz
  --help             Bu yardım mesajını gösterir

TXT Dosya Formatları:

FORMAT 1 (Önerilen - Bold):
  **Arco Berjer**
  Yaşam alanlarının köşelerinde modern bir sığınak...
  
  **Vela Berjer**
  Rüzgarın yelkenlerde bıraktığı zarif kıvrımlardan...

FORMAT 2 (Klasik):
  BERJERLER
  Arco Berjer
  Yaşam alanlarının köşelerinde modern bir sığınak...
  
  Vela Berjer
  Rüzgarın yelkenlerde bıraktığı zarif kıvrımlardan...

Kurallar:
  Format 1: Ürün adları **bold** içinde (**Ürün Adı**)
  Format 2: Kategori BÜYÜK HARFLE, ürün adı başta, boş satırlarla ayrılmış

Örnekler:
  # Test modu (önerilen)
  node src/scripts/bulkDescriptionImport.js ./aciklamalar.txt --dry-run

  # Gerçek import (sadece boş açıklamalara ekler)
  node src/scripts/bulkDescriptionImport.js ./aciklamalar.txt

  # Tüm açıklamaları güncelle
  node src/scripts/bulkDescriptionImport.js ./aciklamalar.txt --overwrite
        `);
        process.exit(0);
    }

    const txtFile = args[0];
    const dryRun = args.includes('--dry-run');
    const overwrite = args.includes('--overwrite');

    const importer = new BulkDescriptionImporter(txtFile);

    importer.import(dryRun, overwrite)
        .then(() => {
            console.log('✨ İşlem tamamlandı!');
            process.exit(0);
        })
        .catch(error => {
            console.error('💥 İşlem başarısız:', error);
            process.exit(1);
        });
}

module.exports = BulkDescriptionImporter;