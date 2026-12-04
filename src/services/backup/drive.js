// src/services/backup/drive.js - Google Drive (OAuth, sadece uygulamanın kendi oluşturduğu dosyalar: drive.file)
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER = 'application/vnd.google-apps.folder';
const SCOPES = ['openid', 'email', 'https://www.googleapis.com/auth/drive.file'];

const hasClient = (cfg) => Boolean(cfg.drive_client_id && cfg.drive_client_secret);
const isConnected = (cfg) => Boolean(hasClient(cfg) && cfg.drive_refresh_token);

const authUrl = (cfg, redirectUri, state) => `${AUTH_URL}?` + new URLSearchParams({
    client_id: cfg.drive_client_id,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    state
});

const tokenRequest = async (params) => {
    const res = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(params),
        signal: AbortSignal.timeout(30000)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Google: ${data.error_description || data.error || res.status}`);
    return data;
};

// Yetki kodunu yenileme anahtarına çevir; hesabın e-postasını id_token'dan oku
const exchangeCode = async (cfg, code, redirectUri) => {
    const data = await tokenRequest({
        code, redirect_uri: redirectUri, grant_type: 'authorization_code',
        client_id: cfg.drive_client_id, client_secret: cfg.drive_client_secret
    });
    if (!data.refresh_token) throw new Error('Google yenileme anahtarı vermedi; bağlantıyı kesip tekrar deneyin');
    let email = '';
    try { email = JSON.parse(Buffer.from(data.id_token.split('.')[1], 'base64url').toString()).email || ''; } catch (e) { /* e-posta zorunlu değil */ }
    return { refreshToken: data.refresh_token, email };
};

const accessToken = async (cfg) => (await tokenRequest({
    grant_type: 'refresh_token', refresh_token: cfg.drive_refresh_token,
    client_id: cfg.drive_client_id, client_secret: cfg.drive_client_secret
})).access_token;

const api = async (token, url, opts = {}) => {
    const res = await fetch(url, {
        ...opts,
        headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) },
        signal: AbortSignal.timeout(opts.timeout || 60000)
    });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Drive: ${data.error?.message || res.status}`);
    return data;
};

const q = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

const listFiles = async (token, parentId, extra = '') => {
    const files = [];
    let pageToken;
    do {
        const params = new URLSearchParams({
            q: `'${q(parentId)}' in parents and trashed = false${extra}`,
            fields: 'nextPageToken, files(id, name, size, createdTime, mimeType)',
            pageSize: '1000',
            orderBy: 'createdTime desc'
        });
        if (pageToken) params.set('pageToken', pageToken);
        const data = await api(token, `${API}/files?${params}`);
        files.push(...data.files);
        pageToken = data.nextPageToken;
    } while (pageToken);
    return files;
};

const ensureFolder = async (token, name, parentId = 'root') => {
    const found = await listFiles(token, parentId, ` and mimeType = '${FOLDER}' and name = '${q(name)}'`);
    if (found.length) return found[0].id;
    const created = await api(token, `${API}/files?fields=id`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, mimeType: FOLDER, parents: [parentId] })
    });
    return created.id;
};

// Kesintili (resumable) yükleme: büyük dosyalarda (ör. 50+ MB katalog PDF) da çalışır
const uploadFile = async (token, parentId, name, buffer, mimeType = 'application/octet-stream') => {
    const init = await fetch(`${UPLOAD}?uploadType=resumable&fields=id`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mimeType, 'X-Upload-Content-Length': String(buffer.length) },
        body: JSON.stringify({ name, parents: [parentId] }),
        signal: AbortSignal.timeout(30000)
    });
    if (!init.ok) throw new Error(`Drive yükleme başlatılamadı: ${init.status}`);
    const res = await fetch(init.headers.get('location'), {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: buffer,
        signal: AbortSignal.timeout(10 * 60000)
    });
    if (!res.ok) throw new Error(`Drive yükleme hatası: ${res.status}`);
    return (await res.json()).id;
};

const deleteFile = (token, id) => api(token, `${API}/files/${encodeURIComponent(id)}`, { method: 'DELETE' });

module.exports = { hasClient, isConnected, authUrl, exchangeCode, accessToken, listFiles, ensureFolder, uploadFile, deleteFile };
