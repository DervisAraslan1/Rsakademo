// src/services/backup/index.js - Yedekleme: veritabanı dökümü + yerel kopya + Google Drive + Telegram bildirimi
// Ayarlar 'settings' tablosunda 'backup_' önekiyle tutulur (getSettings bunları sayfalara göndermez).
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { Settings } = require('../../models');
const { getUploadsRoot } = require('../../middleware/upload');
const { dumpDatabase } = require('./dbDump');
const telegram = require('./telegram');
const drive = require('./drive');

const PREFIX = 'backup_';
const FILE_RE = /^mcc-yedek-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}(-\d+)?\.sql\.gz$/;
const DEFAULTS = {
    auto_enabled: 'false', hour: '3', keep: '30', include_uploads: 'true',
    tg_token: '', tg_chat: '', tg_send_file: 'true',
    drive_client_id: '', drive_client_secret: '', drive_refresh_token: '', drive_email: '',
    drive_root_id: '', last_hash: '', last_auto_date: '', history: '[]'
};
const SECRET_KEYS = ['tg_token', 'drive_client_secret', 'drive_refresh_token'];

const isPackaged = typeof process.pkg !== 'undefined';
const backupDir = () => (isPackaged
    ? path.join(path.dirname(process.execPath), 'backups')
    : path.join(__dirname, '..', '..', '..', 'backups'));

// Türkiye saati (UTC+3, 2016'dan beri yaz saati yok); sunucu UTC olsa da saat doğru seçilsin
const trNow = () => {
    const d = new Date(Date.now() + 3 * 3600 * 1000);
    const p = n => String(n).padStart(2, '0');
    return {
        date: `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`,
        time: `${p(d.getUTCHours())}-${p(d.getUTCMinutes())}`,
        hour: d.getUTCHours(),
        label: `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`
    };
};

const getConfig = async () => {
    const rows = await Settings.findAll({ where: { key: Object.keys(DEFAULTS).map(k => PREFIX + k) } });
    const cfg = { ...DEFAULTS };
    rows.forEach(r => { cfg[r.key.slice(PREFIX.length)] = r.value ?? ''; });
    return cfg;
};

const setConfig = async (values) => {
    for (const [k, v] of Object.entries(values)) {
        if (!(k in DEFAULTS)) continue;
        await Settings.upsert({ key: PREFIX + k, value: v == null ? '' : String(v), type: 'text', description: 'Yedekleme ayarı', visible: 0 });
    }
};

// Panelde gösterilecek hâli: gizli değerler yerine sadece "kayıtlı mı"
const publicConfig = (cfg) => {
    const out = { ...cfg };
    SECRET_KEYS.forEach(k => { out[k + '_set'] = Boolean(cfg[k]); delete out[k]; });
    delete out.history; delete out.last_hash;
    out.tg_ready = telegram.isConfigured(cfg);
    out.drive_has_client = drive.hasClient(cfg);
    out.drive_connected = drive.isConnected(cfg);
    return out;
};

const getHistory = (cfg) => { try { return JSON.parse(cfg.history || '[]'); } catch (e) { return []; } };

const addHistory = async (entry) => {
    const cfg = await getConfig();
    const list = [entry, ...getHistory(cfg)].slice(0, 30);
    await setConfig({ history: JSON.stringify(list) });
};

const listLocal = () => {
    const dir = backupDir();
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir)
        .filter(f => FILE_RE.test(f))
        .map(f => { const st = fs.statSync(path.join(dir, f)); return { name: f, size: st.size, mtime: st.mtime }; })
        .sort((a, b) => b.name.localeCompare(a.name));
};

const localPath = (name) => {
    const base = path.basename(String(name || ''));
    if (!FILE_RE.test(base)) return null;
    const full = path.join(backupDir(), base);
    return fs.existsSync(full) ? full : null;
};

const deleteLocal = (name) => { const p = localPath(name); if (!p) return false; fs.unlinkSync(p); return true; };

const pruneLocal = (keep) => listLocal().slice(keep).forEach(f => fs.unlinkSync(path.join(backupDir(), f.name)));

const fmtSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// Drive'daki uploads kopyasına sadece eksik dosyaları gönder
const syncUploads = async (token, rootId) => {
    const root = getUploadsRoot();
    if (!fs.existsSync(root)) return 0;
    const upId = await drive.ensureFolder(token, 'uploads', rootId);
    let sent = 0;
    for (const sub of fs.readdirSync(root, { withFileTypes: true })) {
        if (!sub.isDirectory()) continue;
        const local = fs.readdirSync(path.join(root, sub.name), { withFileTypes: true }).filter(f => f.isFile()).map(f => f.name);
        if (!local.length) continue;
        const folderId = await drive.ensureFolder(token, sub.name, upId);
        const remote = new Set((await drive.listFiles(token, folderId)).map(f => f.name));
        for (const name of local) {
            if (remote.has(name)) continue;
            await drive.uploadFile(token, folderId, name, fs.readFileSync(path.join(root, sub.name, name)));
            sent++;
        }
    }
    return sent;
};

let running = null;
const isRunning = () => Boolean(running);

/**
 * trigger: 'manual' (her zaman yeni dosya) | 'auto' (veritabanı değişmediyse dosya üretmez)
 */
const runBackup = async (trigger = 'manual') => {
    if (running) return { status: 'busy' };
    running = trigger;
    const now = trNow();
    const entry = { at: now.label, trigger, status: 'ok', steps: [] };
    let cfg;
    try {
        cfg = await getConfig();
        const keep = Math.min(Math.max(parseInt(cfg.keep, 10) || 30, 1), 365);

        // 1) Veritabanı dökümü
        const { sql } = await dumpDatabase();
        const hash = crypto.createHash('sha256').update(sql).digest('hex');
        const changed = hash !== cfg.last_hash;
        let file = null, gz = null;
        if (trigger === 'manual' || changed) {
            gz = zlib.gzipSync(sql, { level: 9 });
            fs.mkdirSync(backupDir(), { recursive: true });
            let name = `mcc-yedek-${now.date}_${now.time}.sql.gz`;
            for (let i = 2; fs.existsSync(path.join(backupDir(), name)); i++) name = `mcc-yedek-${now.date}_${now.time}-${i}.sql.gz`;
            fs.writeFileSync(path.join(backupDir(), name), gz);
            pruneLocal(keep);
            file = name;
            entry.file = name;
            entry.size = gz.length;
            entry.steps.push(`Veritabanı: ${fmtSize(gz.length)}`);
            await setConfig({ last_hash: hash });
        } else {
            entry.steps.push('Veritabanı: değişiklik yok');
        }

        // 2) Google Drive
        let newUploads = 0;
        if (drive.isConnected(cfg)) {
            try {
                const token = await drive.accessToken(cfg);
                let rootId = cfg.drive_root_id;
                if (!rootId) { rootId = await drive.ensureFolder(token, 'MCC Exclusive Yedek'); await setConfig({ drive_root_id: rootId }); }
                const dbId = await drive.ensureFolder(token, 'veritabani', rootId);
                if (file) {
                    await drive.uploadFile(token, dbId, file, gz, 'application/gzip');
                    const old = (await drive.listFiles(token, dbId)).filter(f => FILE_RE.test(f.name)).slice(keep);
                    for (const f of old) await drive.deleteFile(token, f.id);
                }
                if (cfg.include_uploads === 'true') newUploads = await syncUploads(token, rootId);
                entry.steps.push(`Drive: ${file ? 'veritabanı yüklendi' : 'veritabanı aynı'}${cfg.include_uploads === 'true' ? `, ${newUploads} yeni görsel` : ''}`);
            } catch (e) {
                entry.status = 'warning';
                entry.steps.push(`Drive HATA: ${e.message}`);
            }
        }

        // Otomatik yedekte hiçbir şey değişmediyse sessiz geç
        if (trigger === 'auto' && !file && !newUploads && entry.status === 'ok') {
            entry.status = 'skip';
            await addHistory(entry);
            return entry;
        }

        // 3) Telegram bildirimi
        if (telegram.isConfigured(cfg)) {
            try {
                const head = entry.status === 'ok' ? '✅ MCC Exclusive yedek tamam' : '⚠️ MCC Exclusive yedek kısmen başarılı';
                const text = `${head}\n${now.label} (${trigger === 'auto' ? 'otomatik' : 'elle'})\n${entry.steps.join('\n')}`;
                if (file && cfg.tg_send_file === 'true' && gz.length <= telegram.MAX_FILE) await telegram.sendDocument(cfg, gz, file, text);
                else await telegram.sendMessage(cfg, text);
                entry.steps.push('Telegram: gönderildi');
            } catch (e) {
                entry.status = 'warning';
                entry.steps.push(`Telegram HATA: ${e.message}`);
            }
        }
    } catch (e) {
        entry.status = 'error';
        entry.steps.push(`HATA: ${e.message}`);
        console.error('Yedekleme hatası:', e);
        if (cfg && telegram.isConfigured(cfg)) {
            telegram.sendMessage(cfg, `❌ MCC Exclusive YEDEK ALINAMADI\n${now.label}\n${e.message}`).catch(() => {});
        }
    } finally {
        running = null;
    }
    await addHistory(entry).catch(err => console.error('Yedek geçmişi yazılamadı:', err.message));
    if (entry.status !== 'ok') console.warn(`Yedekleme (${trigger}) ${entry.status}: ${entry.steps.join(' | ')}`);
    return entry;
};

// Her dakika kontrol: otomatik yedek açıksa ve seçilen saate gelindiyse günde bir kez çalıştır
let timer = null;
const startScheduler = () => {
    if (timer) return;
    timer = setInterval(async () => {
        try {
            const cfg = await getConfig();
            const now = trNow();
            if (cfg.auto_enabled !== 'true' || now.hour !== parseInt(cfg.hour, 10) || cfg.last_auto_date === now.date || running) return;
            await setConfig({ last_auto_date: now.date });
            await runBackup('auto');
        } catch (e) {
            console.error('Yedek zamanlayıcı hatası:', e.message);
        }
    }, 60 * 1000);
    timer.unref();
};

module.exports = {
    getConfig, setConfig, publicConfig, getHistory, listLocal, localPath, deleteLocal,
    runBackup, isRunning, startScheduler, fmtSize, backupDir, telegram, drive
};
