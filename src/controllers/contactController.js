const { Contact, Settings, Category } = require('../models');

const { getSettings } = require('../utils/settings');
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
            const settings = await getSettings();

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
            const str = v => (typeof v === 'string' ? v.trim() : '');
            const name = str(req.body.name), email = str(req.body.email), phone = str(req.body.phone);
            const subject = str(req.body.subject), message = str(req.body.message);

            if (!name || !email || !subject || !message) {
                return res.status(400).json({
                    success: false,
                    message: 'Lütfen tüm zorunlu alanları doldurun'
                });
            }

            if (name.length > 100 || email.length > 150 || phone.length > 30 || subject.length > 200 || message.length > 5000
                || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                return res.status(400).json({
                    success: false,
                    message: 'Lütfen alanları kontrol edin (geçerli e-posta, makul uzunluk)'
                });
            }

            const ip = req.ip;

            await Contact.create({
                name,
                email,
                phone: phone || null,
                subject,
                message,
                ip_address: ip,
                status: 'new'
            });

            res.json({
                success: true,
                message: 'Mesajınız başarıyla gönderildi. En kısa sürede size dönüş yapacağız.'
            });

        } catch (error) {
            console.error('Contact submit error:', error);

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