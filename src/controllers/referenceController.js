// src/controllers/referenceController.js
const Reference = require('../models/Reference');
const Settings = require('../models/Settings');
const Category = require('../models/Category');

exports.index = async (req, res) => {
    try {
        const references = await Reference.findAll({
            where: { is_active: true },
            order: [['order', 'ASC'], ['created_at', 'DESC']]
        });

        const settings = await Settings.findOne();
        const categories = await Category.findAll({
            where: { parent_id: null },
            include: [{
                model: Category,
                as: 'children'
            }],
            order: [['order', 'ASC']]
        });

        res.render('pages/references', {
            references,
            settings,
            categories
        });
    } catch (error) {
        console.error('Referanslar yüklenirken hata:', error);
        res.status(500).send('Bir hata oluştu');
    }
};