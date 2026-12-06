# Публичная версия AYAZ RUSH

Играть: https://ayaz-rush.netlify.app/
Код: https://github.com/hex358/ayaz-ata-swag/tree/claude/ayaz-rush

Netlify site: `69bed6f0-4158-4dc6-8818-6722825a1f49`
Production deploy: `6b153c7e34c7082ff42fc89f`
Игровая сборка: коммит `2ee0572`.

Проверка публичного сайта: три полных заезда с победой, одинаковый сид после перезагрузки, сохранение задания посреди заезда, отсутствие повторных наград, мобильное меню 375px, без ошибок JavaScript.

Защита: демонстрация запускается локально через `index.html`; публикация только запасной вариант.

Повторный выпуск:
```
npm ci
npm run build:site
netlify deploy --prod --no-build --site 69bed6f0-4158-4dc6-8818-6722825a1f49 --dir site
```

`.netlify/` и `site/` не коммитятся. В `site/` копируются только игра, stylesheet и публичные assets.
