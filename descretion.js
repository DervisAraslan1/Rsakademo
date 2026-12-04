const fs = require('fs');
const path = require('path');
const { Op, col, where } = require('sequelize');
const Product = require('./src/models/Product'); // yolu gerekirse ayarla

async function exportProducts() {
    try {
        const products = await Product.findAll({
            attributes: ['name'],
            where: {
                [Op.or]: [
                    { description: null },
                    { description: '' },
                    {
                        description: {
                            [Op.like]: '% ürün açıklaması'
                        }
                    }
                ]
            }
        });

        if (!products.length) {
            console.log('Açıklaması olmayan ürün bulunamadı.');
            return;
        }

        const content = products
            .map(p => p.name)
            .join('\n');

        const filePath = path.join(__dirname, 'aciklamasi_olmayan_urunler.txt');
        fs.writeFileSync(filePath, content, 'utf8');

        console.log(`✅ ${products.length} ürün txt dosyasına yazıldı`);
        console.log(`📄 Dosya: ${filePath}`);

    } catch (err) {
        console.error('❌ Hata:', err);
    }
}

exportProducts();
