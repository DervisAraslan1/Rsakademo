// src/services/backup/dbDump.js - Veritabanının SQL dökümü (mysqldump gerektirmez)
// Sunucuda mysqldump kurulu olmayabilir (pkg ile tek dosya yayın), bu yüzden döküm uygulama içinden alınır.
// Çıktıda tarih/saat satırı YOK: aynı veri her zaman aynı metni üretir, böylece "değişiklik var mı" özetle anlaşılır.
const mysql = require('mysql2/promise');

const BATCH = 500;

const connect = () => mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    charset: 'utf8mb4',
    // Tarihler metin olarak gelsin; saat dilimi dönüşümü olmasın, geri yüklemede birebir aynı değer yazılsın
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true
});

const dumpDatabase = async () => {
    const conn = await connect();
    try {
        const out = [
            `-- MCC Exclusive veritabanı yedeği (${process.env.DB_NAME})`,
            '-- Geri yükleme: mysql -u KULLANICI -p VERITABANI < dosya.sql',
            'SET NAMES utf8mb4;',
            'SET FOREIGN_KEY_CHECKS=0;',
            ''
        ];

        const [tables] = await conn.query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
        const names = tables.map(r => Object.values(r)[0]).sort();

        for (const table of names) {
            const [[create]] = await conn.query('SHOW CREATE TABLE ??', [table]);
            // AUTO_INCREMENT sayacı veri değil (her ayar kaydında artar); geri yüklemede en büyük id'den devam eder
            const ddl = create['Create Table'].replace(/ AUTO_INCREMENT=\d+/, '');
            out.push(`DROP TABLE IF EXISTS \`${table}\`;`, `${ddl};`, '');

            // Sabit sıra: birincil anahtara göre (yoksa ilk sütun)
            const [keys] = await conn.query("SHOW KEYS FROM ?? WHERE Key_name = 'PRIMARY'", [table]);
            const orderBy = keys.length
                ? keys.sort((a, b) => a.Seq_in_index - b.Seq_in_index).map(k => conn.escapeId(k.Column_name)).join(', ')
                : '1';

            // Yedekleme ayarları (bot anahtarı, Drive yetkisi, yedek geçmişi) dökümün dışında:
            // hem gizli anahtarlar yedek dosyasıyla Telegram/Drive'a gitmez, hem de her yedek kendi
            // geçmişini yazdığı için döküm her seferinde "değişmiş" görünmez.
            const where = table === 'settings' ? "WHERE `key` NOT LIKE 'backup\_%'" : '';
            for (let offset = 0; ; offset += BATCH) {
                const [rows, fields] = await conn.query(`SELECT * FROM ?? ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`, [table, BATCH, offset]);
                if (!rows.length) break;
                const cols = fields.map(f => conn.escapeId(f.name)).join(', ');
                const values = rows.map(row => '(' + fields.map(f => conn.escape(row[f.name])).join(', ') + ')').join(',\n');
                out.push(`INSERT INTO \`${table}\` (${cols}) VALUES\n${values};`);
                if (rows.length < BATCH) break;
            }
            out.push('');
        }

        out.push('SET FOREIGN_KEY_CHECKS=1;', '');
        return { sql: out.join('\n'), tables: names.length };
    } finally {
        await conn.end();
    }
};

module.exports = { dumpDatabase };
