# Превью-стенд на VPS (primeglow.cloud)

Два сайта в одном приложении: агро-маркетплейс в корне (`/`, `/en/`) и ИТ-сайт в `/it/`, `/it/en/` (свои `it/it.js` и `it/it.css`, без ссылок на агро).

Адрес: https://agroai.187-124-188-45.sslip.io (временный, закрыт от поисковиков через `NOINDEX=1`).

| Что | Где |
|---|---|
| Код (клон ветки `claude/blissful-darwin-ch9arq`) | `/srv/ai-agents/agroai-site` (в контейнер монтируется только для чтения) |
| Node.js 22 (официальная сборка, проверена по SHA256) | `/srv/ai-agents/agroai-site/.runtime` |
| Данные (`db.json`) и `.env` с `ADMIN_TOKEN`, `BUYER_INVITE_CODES` | `/srv/ai-agents/agroai-data` (права 600 на `.env`) |
| Контейнер | `agroai-site`, образ `amazon-tool-base`, сеть `n8n_default`, HTTPS через существующий Traefik (Let's Encrypt) |

Контейнер отдельный и не связан с сервисами amazon-tool-suite: свой роутер `agroai` в Traefik, свои папки.

## Обновить после пуша в ветку

```bash
cd /srv/ai-agents/agroai-site && git pull && docker restart agroai-site
```

Статика (HTML/CSS/JS) обновляется сразу после `git pull`. Перезапуск нужен только при изменении `server.js` и `lib/`.

## Перенести на свой домен

1. Направить A-запись домена на `187.124.188.45`.
2. Пересоздать контейнер с правилом `Host(\`домен\`) || Host(\`www.домен\`)` вместо sslip-адреса.
3. Убрать `NOINDEX=1` из `/srv/ai-agents/agroai-data/.env`.

Для продакшена с реальными данными и рекламой — см. `DATA_LEGAL.md`, раздел 2: отдельный сервер в ЕС.
