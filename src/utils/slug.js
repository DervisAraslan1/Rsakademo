// src/utils/slug.js - Türkçe uyumlu URL kısaltması
// Önceden aynı dönüşüm 6 yerde kopyalanmıştı; büyük 'İ' toLowerCase ile 'i̇' olup fazladan tire üretiyordu.
const MAP = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

const makeSlug = (text) => String(text || '')
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // birleşik işaretler (ör. i̇ noktası)
    .replace(/[çğıöşüâîû]/g, ch => MAP[ch])
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'kayit';

module.exports = { makeSlug };
