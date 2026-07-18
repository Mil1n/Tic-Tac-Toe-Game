# 🎮 NeoTac 2025 — Modern Tic-Tac-Toe

**NeoTac 2025** переосмысляет классические крестики-нолики как быстрый, стильный digital-продукт: неоновый glassmorphism, адаптивный AI, power-ups, таймеры, социальные реакции, сезонный прогресс и friend-code интерфейс для Online PvP концепта.

---

## 🚀 Возможности

- 🎯 **4 режима игры**:
  - **Classic** — чистая классика без ограничений
  - **Timed** — партии на 30, 60 или 90 секунд
  - **Power-Ups** — способности Swap, Block и Double Move
  - **Online PvP** — friend-room UI с кодом комнаты, реакциями и рейтингом
- 🧠 **Adaptive AI**:
  - Rookie — случайные ходы
  - Adaptive — сложность меняется по счёту матча
  - Master — minimax-стратегия
- ⚡ **Специальные способности**:
  - **Swap** — заменить символ соперника на свой
  - **Block** — заблокировать свободную клетку
  - **Double** — получить дополнительный ход
- 🎨 **Визуальный стиль 2025**:
  - футуристический минимализм
  - мягкие градиенты
  - glassmorphism
  - неоновые акценты
  - dark/light themes: Cosmic, Aurora, Daylight
- ✨ **UX / UI**:
  - one-tap управление
  - микроанимации ходов
  - оживающая линия победы
  - haptic feedback через `navigator.vibrate` на мобильных устройствах
  - мягкие sci-fi звуки через Web Audio API
- 🌍 **Социальные механики**:
  - код комнаты для друзей
  - quick reactions
  - leaderboard mock
  - сезонный XP и рейтинг
  - кастомизация символов
- 📈 **Метапрогресс и обучение**:
  - статистика игрока, streak и любимый режим
  - история последних матчей с replay
  - achievements и расширенная ранговая лестница
  - подсказки для следующего хода
  - клавиатурное управление и PWA/offline shell

---

## 🧩 Структура проекта

```text
.
├── index.html    # Семантическая разметка игрового интерфейса
├── styles.css    # Glassmorphism, responsive layout, темы и анимации
├── script.js     # DOM, режимы, power-ups, таймеры, replay и состояние
├── game-core.js  # Чистая игровая логика и AI для браузера и тестов
├── tests/        # Node test runner coverage для ядра игры
├── package.json  # Скрипт npm test
├── manifest.json # PWA metadata
├── sw.js         # Offline cache service worker
├── icon.svg      # PWA icon
└── README.md
```

---

## ⚡ Запуск

Откройте `index.html` в браузере или запустите локальный сервер:

```bash
python3 -m http.server 8080
```

Затем перейдите на `http://localhost:8080`.

Проверка чистой игровой логики:

```bash
npm test
```

---

## 🛠 Технологии

- HTML5
- CSS3
- Vanilla JavaScript (ES6+)
- LocalStorage
- Web Audio API
- Vibration API
- Service Worker / Web App Manifest
- Node.js test runner

---

## 📄 Лицензия

MIT
