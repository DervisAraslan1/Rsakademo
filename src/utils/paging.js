// src/utils/paging.js - Sorgu parametrelerinden güvenli sayfa/limit okuma
// Negatif/bozuk sayfa 500 hatasına, sınırsız limit tüm tabloyu tek istekte dökmeye yol açıyordu.

const MAX_PAGE = 10000;

const toPage = (value, fallback = 1) => {
    const n = parseInt(value, 10);
    return Number.isFinite(n) && n >= 1 ? Math.min(n, MAX_PAGE) : fallback;
};

const toLimit = (value, fallback = 12, max = 50) => {
    const n = parseInt(value, 10);
    return Number.isFinite(n) && n >= 1 ? Math.min(n, max) : fallback;
};

module.exports = { toPage, toLimit };
