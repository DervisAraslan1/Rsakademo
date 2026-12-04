# MCC Exclusive - iki aşamalı imaj
# 1) Derleme: kaynak kod SADECE bu aşamada bulunur; pkg ile tek çalıştırılabilir dosyaya derlenir.
FROM node:22-bookworm-slim AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY app.js ./
COPY src ./src
COPY views ./views
RUN npx pkg . --targets node22-linux-x64 --output /out/mcc

# 2) Çalışma: son imajda kaynak kod yok, sadece derlenmiş dosya ve statik dosyalar
FROM debian:bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates tini \
 && rm -rf /var/lib/apt/lists/* \
 && useradd --system --uid 10001 --no-create-home mcc
WORKDIR /app
COPY --from=build /out/mcc /app/mcc
COPY public /app/public
# Görseller ve yerel yedekler sunucudaki klasörlere bağlanır (bkz. deploy/sunucu-kur.sh)
RUN mkdir -p /app/public/uploads /app/backups && chown mcc /app/public/uploads /app/backups
USER mcc
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["/app/mcc"]
