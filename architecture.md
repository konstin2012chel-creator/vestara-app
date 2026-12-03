# Архитектура

_Ведёт technical-director._

## Реестр технического долга
- index.html ≈ 890 КБ монолита.
- Повторяющиеся имена функций в index.html (draw, tick, install, can, save…): проверить, что они изолированы в замыканиях.
- sw.js SHELL не включает army.js, portraits.js, newsimg.js.
