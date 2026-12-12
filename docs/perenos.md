# Как перенести сайт на свой сервер

Сайт состоит из готовых файлов: серверная программа и база данных ему не нужны. Подойдёт любой хостинг, который отдаёт файлы по HTTPS.

## Свой домен, но по-прежнему GitHub Pages

1. В репозитории: **Settings → Pages → Custom domain**, вписать домен и настроить DNS, как подскажет GitHub.
2. В `.github/workflows/deploy.yml` добавить к шагу сборки:

   ```yaml
   env:
     SITE_URL: https://example.com
     BASE_PATH: /
   ```

## Свой сервер

1. Собрать сайт под новый адрес. В PowerShell:

   ```powershell
   $env:SITE_URL = 'https://example.com'; $env:BASE_PATH = '/'; npm run build
   ```

2. Скопировать содержимое папки `dist` в папку сайта на сервере.
3. Настроить сервер. Пример для nginx:

   ```nginx
   server {
     listen 443 ssl;
     http2 on;
     server_name example.com;
     # ssl_certificate и ssl_certificate_key: бесплатно выдаёт Let's Encrypt
     root /var/www/lumenoir;
     index index.html;
     error_page 404 /404.html;
     gzip on;
     gzip_types text/css text/javascript application/javascript image/svg+xml application/xml;
     location /_astro/ { add_header Cache-Control "public, max-age=31536000, immutable"; }
     location / { try_files $uri $uri/ =404; }
   }
   ```

4. Проверить главную, `/support/`, `/privacy/` и несуществующий адрес.

## После переноса

- Поменять ссылки на поддержку и политику в App Store Connect.
- Переписать раздел «This website» в «Privacy Policy»: там сказано, что сайт размещён на GitHub Pages. На своём сервере журналы посещений ведёте уже вы.
- Старый адрес не отключать сразу: на него могут вести ссылки из App Store и приложения.
