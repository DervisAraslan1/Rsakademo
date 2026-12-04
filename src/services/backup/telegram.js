// src/services/backup/telegram.js - Telegram bot ile bildirim / dosya gönderme
// Token veya sohbet kimliği boşsa hiçbir istek yapılmaz.
const API = 'https://api.telegram.org';
const MAX_FILE = 45 * 1024 * 1024; // Bot API sınırı 50 MB

const isConfigured = (cfg) => Boolean(cfg.tg_token && cfg.tg_chat);

const call = async (token, method, body, isForm = false) => {
    const res = await fetch(`${API}/bot${token}/${method}`, {
        method: 'POST',
        headers: isForm ? undefined : { 'Content-Type': 'application/json' },
        body: isForm ? body : JSON.stringify(body),
        signal: AbortSignal.timeout(60000)
    });
    const data = await res.json().catch(() => ({}));
    if (!data.ok) throw new Error(`Telegram: ${data.description || res.status}`);
    return data.result;
};

const sendMessage = (cfg, text) => call(cfg.tg_token, 'sendMessage', { chat_id: cfg.tg_chat, text, disable_web_page_preview: true });

const sendDocument = async (cfg, buffer, filename, caption) => {
    if (buffer.length > MAX_FILE) throw new Error('Telegram: dosya 45 MB sınırını aşıyor');
    const form = new FormData();
    form.append('chat_id', cfg.tg_chat);
    if (caption) form.append('caption', caption);
    form.append('document', new Blob([buffer]), filename);
    return call(cfg.tg_token, 'sendDocument', form, true);
};

// Bota son yazılan sohbetleri bul (kullanıcı önce bota /start yazmalı)
const findChats = async (token) => {
    const updates = await call(token, 'getUpdates', { limit: 50 });
    const chats = new Map();
    for (const u of updates) {
        const chat = (u.message || u.channel_post || u.my_chat_member || {}).chat;
        if (chat) chats.set(String(chat.id), chat.title || [chat.first_name, chat.last_name].filter(Boolean).join(' ') || chat.username || String(chat.id));
    }
    return [...chats.entries()].map(([id, name]) => ({ id, name }));
};

module.exports = { isConfigured, sendMessage, sendDocument, findChats, MAX_FILE };
