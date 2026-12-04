// src/utils/password.js - Admin şifre kuralları
const COMMON = new Set([
    'admin', 'admin123', 'admin1234', 'superadmin', 'superadmin123', 'password', 'password123',
    '123456', '12345678', '123456789', 'qwerty', 'qwerty123', '111111', 'mcc', 'mcc123', 'mobilya123', 'sifre', 'sifre123'
]);

const COMMON_BASES = new Set(['admin', 'superadmin', 'password', 'sifre', 'parola', 'qwerty', 'mobilya', 'mcc', 'mccexclusive', 'exclusive', 'abc', 'test']);

// Giriş anında (düz şifre elimizdeyken) zayıf mı diye bakılır; sonuç oturumda tutulur
const isWeakPassword = (password, username = '') => {
    const p = String(password || '');
    const lower = p.toLocaleLowerCase('tr-TR');
    const user = String(username || '').toLocaleLowerCase('tr-TR');
    // Harf kısmı: "gecici12345" -> "gecici"; kullanıcı adının parçası ya da yaygın kelimeyse zayıf
    const letters = lower.replace(/[^a-zçğıöşü]/g, '');
    return p.length < 10
        || COMMON.has(lower)
        || COMMON_BASES.has(letters)
        || letters.length < 4
        || (user && (lower.includes(user) || user.includes(letters)))
        || /^\d+$/.test(p)
        || !/[a-zA-ZçğıöşüÇĞİÖŞÜ]/.test(p)
        || !/\d/.test(p);
};

// Yeni şifre için hata mesajı (sorun yoksa null)
const newPasswordError = (password, username = '') => {
    const p = String(password || '');
    if (p.length < 10) return 'Şifre en az 10 karakter olmalı';
    if (p.length > 128) return 'Şifre en fazla 128 karakter olabilir';
    if (isWeakPassword(p, username)) return 'Şifre harf ve rakam içermeli, kullanıcı adını içermemeli ve tahmin edilmesi kolay olmamalı';
    return null;
};

module.exports = { isWeakPassword, newPasswordError };
