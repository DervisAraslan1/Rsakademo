const { Contact, Settings, Category } = require('../models');

const contactController = {
    // İletişim sayfası
    index: async (req, res) => {
        try {
            // Kategorileri çek (sidebar için)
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

            // Settings
            const settingsData = await Settings.findAll();
            const settings = {};
            settingsData.forEach(s => {
                settings[s.key] = s.value;
            });

            res.render('pages/contact', {
                title: settings.site_name || 'RSAKA',
                categories,
                settings,
                currentCategory: null,
                success: req.query.success
            });
        } catch (error) {
            console.error('Contact page error:', error);
            res.status(500).render('pages/error', {
                title: 'Hata',
                message: 'Sayfa yüklenirken hata oluştu'
            });
        }
    },

    submit: async (req, res) => {
        try {
            const { name, email, phone, subject, message } = req.body;

            console.log('📝 Contact form data:', { name, email, phone, subject, message });

            if (!name || !email || !subject || !message) {
                return res.status(400).json({
                    success: false,
                    message: 'Lütfen tüm zorunlu alanları doldurun'
                });
            }

            const ip = req.headers['x-forwarded-for'] || req.connection.remoteAddress;

            console.log('💾 Saving to database...');

            const contact = await Contact.create({
                name,
                email,
                phone: phone || null,
                subject,
                message,
                ip_address: ip,
                status: 'new'
            });

            console.log('✅ Contact saved successfully! ID:', contact.id);

            res.json({
                success: true,
                message: 'Mesajınız başarıyla gönderildi. En kısa sürede size dönüş yapacağız.'
            });

        } catch (error) {
            console.error('❌ Contact submit error:', error);
            console.error('Error details:', error.message);
            console.error('Stack:', error.stack);

            res.status(500).json({
                success: false,
                message: 'Mesaj gönderilirken bir hata oluştu'
            });
        }
    },

    // Admin - Mesajları listele
    adminList: async (req, res) => {
        try {
            const contacts = await Contact.findAll({
                order: [['createdAt', 'DESC']]
            });

            res.render('admin/contact/index', {
                currentPage: 'contacts',
                layout: 'admin/layout',
                contacts
            });
        } catch (error) {
            console.error('Admin contacts error:', error);
            res.status(500).send('Hata oluştu');
        }
    },

    // Admin - Mesaj detayı
    adminShow: async (req, res) => {
        try {
            const contact = await Contact.findByPk(req.params.id);

            if (!contact) {
                return res.status(404).send('Mesaj bulunamadı');
            }

            if (contact.status === 'new') {
                await contact.update({ status: 'read' });
            }

            res.render('admin/contact/detail', {
                currentPage: 'contacts',
                layout: 'admin/layout',
                contact
            });
        } catch (error) {
            console.error('Contact detail error:', error);
            res.status(500).send('Hata oluştu');
        }
    },

    // Admin - Mesaj sil
    adminDelete: async (req, res) => {
        try {
            const contact = await Contact.findByPk(req.params.id);

            if (!contact) {
                return res.redirect('/admin/contacts');
            }

            await contact.destroy();

            res.redirect('/admin/contacts?success=Mesaj silindi');
        } catch (error) {
            console.error('Contact delete error:', error);
            res.redirect('/admin/contacts?error=Mesaj silinirken hata oluştu');
        }
    },

    // Admin - Durumu güncelle
    adminUpdateStatus: async (req, res) => {
        try {
            const { status } = req.body;
            const contact = await Contact.findByPk(req.params.id);

            if (!contact) {
                return res.status(404).json({ success: false });
            }

            await contact.update({ status });

            res.json({ success: true });
        } catch (error) {
            console.error('Update status error:', error);
            res.status(500).json({ success: false });
        }
    }
};

module.exports = contactController;