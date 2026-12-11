# GIF в BetterBitrix

Модуль входит в основной BetterBitrix.user.js; сборка: node web/build.cjs.
В браузере он читает общий JSON через авторизованный просмотрщик Диска и не хранит ключ в репозитории.
Проверка: node --test web/gif-preview/*.test.cjs и node web/gif-preview/browser.cjs --integrated.
Тест подставляет вымышленный ключ и не обращается к рабочему порталу.
