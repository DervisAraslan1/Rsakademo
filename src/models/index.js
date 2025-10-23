const { sequelize } = require('../config/database');
const Category = require('./Category');
const Product = require('./Product');
const Slider = require('./Slider');
const Settings = require('./Settings');
const Logs = require('./Logs');
const User = require('./User');
const Contact = require('./Contact');
const Reference = require('./Reference');
const Blog = require('./Blog');

// Many-to-Many: Product <-> Category
Product.belongsToMany(Category, {
    through: 'productcategories',
    foreignKey: 'product_id',
    otherKey: 'category_id',
    as: 'categories'
});

Category.belongsToMany(Product, {
    through: 'productcategories',
    foreignKey: 'category_id',
    otherKey: 'product_id',
    as: 'products'
});

// Sync function
const syncDatabase = async () => {
    try {
        const env = process.env.NODE_ENV || 'development';

        await sequelize.authenticate();
        console.log('✅ Database connection established');

        const [results] = await sequelize.query(
            "SELECT COUNT(*) as count FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'products'"
        );

        const tablesExist = results[0].count > 0;

        let syncOptions;

        if (!tablesExist) {
            console.log('🆕 First time setup - creating tables...');
            syncOptions = { force: false, alter: false };
        } else {
            console.log('✅ Tables already exist - skipping sync');
            syncOptions = { force: false, alter: false };
            console.log(`✅ Database ready (${env} mode)`);
            return;
        }

        await sequelize.sync(syncOptions);
        console.log(`✅ Database synced (${env} mode)`);

    } catch (error) {
        console.error('❌ Database sync failed:', error);
        throw error;
    }
};

// Export everything
module.exports = {
    sequelize,
    Category,
    Product,
    Slider,
    Settings,
    Logs,
    User,
    Contact,
    Reference,
    Blog,
    syncDatabase
};