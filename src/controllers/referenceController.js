// src/controllers/referenceController.js
const { Reference, Settings, Category } = require('../models');

exports.index = async (req, res) => {
    try {
        const references = await Reference.findAll({
            where: {
                is_active: true,
                visible: true
            },
            order: [['order', 'ASC'], ['createdAt', 'DESC']]
        });

        // Settings'i çek (product controller gibi)
        const settingsData = await Settings.findAll();
        const settings = {};
        settingsData.forEach(s => {
            settings[s.key] = s.value;
        });

        // Ana kategoriler ve alt kategorileri getir (product controller ile aynı)
        const categories = await Category.findAll({
            where: {
                visible: 1,
                parent_id: null
            },
            include: [{
                model: Category,
                as: 'children',
                where: { visible: 1 },
                required: false
            }],
            order: [
                ['name', 'ASC'],
                [{ model: Category, as: 'children' }, 'name', 'ASC']
            ]
        });

        res.render('pages/references', {
            title: 'Referanslarımız',
            references,
            settings,
            categories
        });
    } catch (error) {
        console.error('Referanslar yüklenirken hata:', error);

        res.status(500).send(`
            <!DOCTYPE html>
            <html lang="tr">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>Hata</title>
                <style>
                    body { 
                        font-family: Arial, sans-serif; 
                        display: flex; 
                        align-items: center; 
                        justify-content: center; 
                        min-height: 100vh; 
                        margin: 0; 
                        background: #f5f5f5; 
                    }
                    .error-box { 
                        background: white; 
                        padding: 40px; 
                        border-radius: 8px; 
                        box-shadow: 0 2px 10px rgba(0,0,0,0.1); 
                        text-align: center; 
                        max-width: 500px;
                    }
                    h1 { color: #dc3545; margin-bottom: 20px; }
                    p { color: #6c757d; margin-bottom: 30px; }
                    a { 
                        display: inline-block; 
                        background: #c8b79c; 
                        color: white; 
                        padding: 12px 30px; 
                        text-decoration: none; 
                        border-radius: 5px; 
                        transition: all 0.3s; 
                    }
                    a:hover { background: #b9a589; }
                </style>
            </head>
            <body>
                <div class="error-box">
                    <h1>Bir Hata Oluştu</h1>
                    <p>Referanslar yüklenirken bir sorun oluştu. Lütfen daha sonra tekrar deneyin.</p>
                    <a href="/">Ana Sayfaya Dön</a>
                </div>
            </body>
            </html>
        `);
    }
};