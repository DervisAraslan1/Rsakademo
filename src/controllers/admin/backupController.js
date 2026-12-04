// src/controllers/admin/backupController.js - Süper admin: yedekleme yönetimi
const crypto = require('crypto');
const backup = require('../../services/backup');

const MESSAGES = {
    started: 'Yedekleme başladı. Bitince aşağıdaki geçmişte görünecek.',
    busy: 'Zaten bir yedekleme çalışıyor, bitmesini bekleyin.',
    saved: 'Ayarlar kaydedildi.',
    tg_saved: 'Telegram bilgileri kaydedildi.',
    tg_removed: 'Telegram bilgileri silindi; bot artık mesaj göndermeyecek.',
    tg_test_ok: 'Test mesajı gönderildi, Telegram\'ı kontrol edin.',
    tg_chat_found: 'Sohbet bulundu ve kaydedildi.',
    drive_client_saved: 'Google uygulama bilgileri kaydedildi. Şimdi "Google hesabını bağla" düğmesine basın.',
    drive_connected: 'Google Drive bağlandı.',
    drive_disconnected: 'Google Drive bağlantısı kesildi.',
    deleted: 'Yedek dosyası silindi.'
};

const baseUrl = (req) => (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
const redirectUri = (req) => `${baseUrl(req)}/admin/backups/drive/callback`;
const back = (res, key, isError = false) => res.redirect(`/admin/backups?${isError ? 'error' : 'success'}=${encodeURIComponent(key)}`);
const str = (v) => (typeof v === 'string' ? v.trim() : '');

const backupController = {
    index: async (req, res) => {
        try {
            const cfg = await backup.getConfig();
            const s = req.query.success, e = req.query.error;
            res.render('admin/backups/index', {
                title: 'Yedekleme',
                layout: 'admin/layout',
                currentPage: 'backups',
                admin: req.session.admin,
                cfg: backup.publicConfig(cfg),
                history: backup.getHistory(cfg),
                files: backup.listLocal(),
                running: backup.isRunning(),
                redirectUri: redirectUri(req),
                fmtSize: backup.fmtSize,
                success: s ? (MESSAGES[s] || s) : null,
                error: e ? (MESSAGES[e] || e) : null
            });
        } catch (error) {
            console.error('Backup page error:', error);
            res.status(500).render('admin/error', { layout: 'admin/layout', currentPage: 'backups', admin: req.session.admin, title: 'Hata', message: 'Yedekleme sayfası yüklenemedi' });
        }
    },

    // Elle yedek: arka planda başlar (görsellerin Drive'a ilk yüklenmesi dakikalar sürebilir)
    run: (req, res) => {
        if (backup.isRunning()) return back(res, 'busy', true);
        backup.runBackup('manual').catch(err => console.error('Elle yedek hatası:', err));
        back(res, 'started');
    },

    saveSchedule: async (req, res) => {
        try {
            const hour = Math.min(Math.max(parseInt(req.body.hour, 10) || 0, 0), 23);
            const keep = Math.min(Math.max(parseInt(req.body.keep, 10) || 30, 1), 365);
            await backup.setConfig({
                auto_enabled: req.body.auto_enabled === 'on' ? 'true' : 'false',
                hour, keep,
                include_uploads: req.body.include_uploads === 'on' ? 'true' : 'false'
            });
            back(res, 'saved');
        } catch (error) {
            back(res, error.message, true);
        }
    },

    saveTelegram: async (req, res) => {
        try {
            const values = {
                tg_chat: str(req.body.tg_chat).slice(0, 50),
                tg_send_file: req.body.tg_send_file === 'on' ? 'true' : 'false'
            };
            const token = str(req.body.tg_token);
            if (token) {
                if (!/^\d+:[\w-]{30,}$/.test(token)) return back(res, 'Bot anahtarı geçersiz görünüyor (örnek: 123456789:ABC...)', true);
                values.tg_token = token;
            }
            await backup.setConfig(values);
            back(res, 'tg_saved');
        } catch (error) {
            back(res, error.message, true);
        }
    },

    removeTelegram: async (req, res) => {
        await backup.setConfig({ tg_token: '', tg_chat: '' });
        back(res, 'tg_removed');
    },

    findTelegramChat: async (req, res) => {
        try {
            const cfg = await backup.getConfig();
            if (!cfg.tg_token) return back(res, 'Önce bot anahtarını kaydedin', true);
            const chats = await backup.telegram.findChats(cfg.tg_token);
            if (!chats.length) return back(res, 'Sohbet bulunamadı: Telegram\'da bota bir mesaj (ör. /start) yazıp tekrar deneyin', true);
            await backup.setConfig({ tg_chat: chats[chats.length - 1].id });
            back(res, 'tg_chat_found');
        } catch (error) {
            back(res, error.message, true);
        }
    },

    testTelegram: async (req, res) => {
        try {
            const cfg = await backup.getConfig();
            if (!backup.telegram.isConfigured(cfg)) return back(res, 'Bot anahtarı ve sohbet kimliği girilmeden test yapılamaz', true);
            await backup.telegram.sendMessage(cfg, '🔔 MCC Exclusive: Telegram yedek bildirimleri çalışıyor.');
            back(res, 'tg_test_ok');
        } catch (error) {
            back(res, error.message, true);
        }
    },

    saveDriveClient: async (req, res) => {
        try {
            const id = str(req.body.drive_client_id), secret = str(req.body.drive_client_secret);
            if (!id.endsWith('.apps.googleusercontent.com')) return back(res, 'İstemci kimliği ".apps.googleusercontent.com" ile bitmeli', true);
            const values = { drive_client_id: id };
            if (secret) values.drive_client_secret = secret;
            const cfg = await backup.getConfig();
            if (!secret && !cfg.drive_client_secret) return back(res, 'İstemci gizli anahtarı gerekli', true);
            await backup.setConfig(values);
            back(res, 'drive_client_saved');
        } catch (error) {
            back(res, error.message, true);
        }
    },

    connectDrive: async (req, res) => {
        const cfg = await backup.getConfig();
        if (!backup.drive.hasClient(cfg)) return back(res, 'Önce Google uygulama bilgilerini girin', true);
        req.session.driveState = crypto.randomBytes(16).toString('hex');
        req.session.save(() => res.redirect(backup.drive.authUrl(cfg, redirectUri(req), req.session.driveState)));
    },

    driveCallback: async (req, res) => {
        try {
            if (req.query.error) return back(res, `Google izni verilmedi (${str(req.query.error)})`, true);
            const state = req.session.driveState;
            delete req.session.driveState;
            if (!state || state !== req.query.state) return back(res, 'Bağlantı isteği doğrulanamadı, tekrar deneyin', true);
            const cfg = await backup.getConfig();
            const { refreshToken, email } = await backup.drive.exchangeCode(cfg, str(req.query.code), redirectUri(req));
            // Yeni hesap: klasör kimliği sıfırlanır, ilk yedekte yeniden oluşturulur
            await backup.setConfig({ drive_refresh_token: refreshToken, drive_email: email, drive_root_id: '' });
            back(res, 'drive_connected');
        } catch (error) {
            back(res, error.message, true);
        }
    },

    disconnectDrive: async (req, res) => {
        await backup.setConfig({ drive_refresh_token: '', drive_email: '', drive_root_id: '' });
        back(res, 'drive_disconnected');
    },

    download: (req, res) => {
        const p = backup.localPath(req.params.file);
        if (!p) return back(res, 'Dosya bulunamadı', true);
        res.download(p);
    },

    destroy: (req, res) => {
        if (!backup.deleteLocal(req.params.file)) return back(res, 'Dosya bulunamadı', true);
        back(res, 'deleted');
    }
};

module.exports = backupController;
