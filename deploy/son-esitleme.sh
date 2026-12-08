#!/bin/sh
# MCC: voidsoft sunucusundan firmanın sunucusuna (mcc-sunucu) SON eşitleme.
# DNS'i çevirmeden hemen önce çalıştır. Kaynak kod gönderilmez; sadece veritabanı ve görseller.
#  1) voidsoft'ta mcc durdurulur (bu arada kimse yazmasın)
#  2) veritabanı dökümü alınır, karşıda silinip yeniden yüklenir, tablo sağlamaları karşılaştırılır
#  3) /srv/mcc (görseller + yerel yedekler) aktarılır, dosya sayısı/boyut karşılaştırılır
#  4) karşıda mcc yeniden başlatılır, Caddy yeniden yüklenir (DNS geçince sertifikayı hemen dener)
# voidsoft'taki mcc DURDURULMUŞ kalır; geri dönmek gerekirse: ssh voidsoft docker start mcc
set -e
ESKI=voidsoft
YENI=mcc-sunucu

echo "==> $ESKI: mcc durduruluyor"
ssh $ESKI 'docker stop mcc >/dev/null'

echo "==> veritabanı aktarılıyor"
ssh $YENI 'docker exec mcc-db sh -c "mariadb -uroot -p\"\$MARIADB_ROOT_PASSWORD\" -e \"DROP DATABASE mobilya_showcase; CREATE DATABASE mobilya_showcase CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL ON mobilya_showcase.* TO \x27mcc\x27@\x27%\x27;\""'
ssh $ESKI 'docker exec mcc-db sh -c "mariadb-dump -uroot -p\"\$MARIADB_ROOT_PASSWORD\" --single-transaction --routines --triggers --events mobilya_showcase" | gzip -1' \
  | ssh $YENI 'gunzip | docker exec -i mcc-db sh -c "mariadb -uroot -p\"\$MARIADB_ROOT_PASSWORD\" mobilya_showcase"'

SUM='docker exec mcc-db sh -c "mariadb -uroot -p\"\$MARIADB_ROOT_PASSWORD\" -N -e \"CHECKSUM TABLE mobilya_showcase.blogs, mobilya_showcase.categories, mobilya_showcase.contacts, mobilya_showcase.logs, mobilya_showcase.productcategories, mobilya_showcase.products, mobilya_showcase.references, mobilya_showcase.settings, mobilya_showcase.sliders, mobilya_showcase.users\""'
a=$(ssh $ESKI "$SUM"); b=$(ssh $YENI "$SUM")
[ "$a" = "$b" ] && echo "    veritabanı birebir" || { echo "!!! veritabanı FARKLI"; echo "$a"; echo "$b"; exit 1; }

echo "==> görseller aktarılıyor"
ssh $ESKI 'tar -C / --numeric-owner -cpf - srv/mcc' | ssh $YENI 'tar -C / --numeric-owner -xpf -'
CNT='echo $(find /srv/mcc/uploads -type f | wc -l) $(du -sb /srv/mcc/uploads | cut -f1)'
a=$(ssh $ESKI "$CNT"); b=$(ssh $YENI "$CNT")
[ "$a" = "$b" ] && echo "    görseller birebir ($a)" || { echo "!!! görseller FARKLI: $a / $b"; exit 1; }

echo "==> $YENI: mcc yeniden başlatılıyor"
ssh $YENI 'docker restart mcc >/dev/null; for i in $(seq 1 30); do c=$(curl -s -o /dev/null -w "%{http_code}" 127.0.0.1:20002/); [ "$c" = 200 ] && break; sleep 2; done; echo "    uygulama: $c"; systemctl reload caddy'
echo "TAMAM. Şimdi mccexclusive.com A kaydını 89.252.153.60 yap."
