# Деплой на Railway.app

## Быстрый старт:

### 1. Загрузи на GitHub
```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/твой_ник/heltervisuals-server.git
git push -u origin main
```

### 2. Подключи к Railway
1. Зайди на **railway.app**
2. Нажми **"New Project"**
3. Выбери **"Deploy from GitHub"**
4. Выбери свой репо
5. Railway сам всё соберёт и запустит

### 3. Добавь Volume (база данных)
В Railway Dashboard:
1. Перейди в свой проект
2. Нажми **"New"** → **"Volume"**
3. Или добавь в `railway.toml`:
```toml
[[volumes]]
mountPath = "/app/server/heltervisuals.db"
size = "1GB"
```
4. И в `railway.json`:
```json
{
  "volumes": [
    {
      "mountPath": "/app/server/heltervisuals.db",
      "size": "1GB"
    }
  ]
}
```

### 4. Получи URL
После деплоя Railway даст тебе URL вида:
```
https://heltervisuals-production.up.railway.app
```

### 5. Обнови preload.js
Замени строку 4 в `preload.js`:
```javascript
const SERVER_URL = 'https://heltervisuals-production.up.railway.app';
```

### 6. Пересобери EXE
```bash
npm run build
```

### 7. Раздавай EXE
Теперь любой компьютер может:
- Зарегистрироваться
- Активировать ключ
- Играть

Всё хранится на Railway 24/7.

## Что уже настроено:

### Админ-панель
- Видна **только админам** (проверка через `isAdmin` в базе)
- Обычные пользователи не видят пункт "Админ" в меню
- Админ может:
  - Создавать ключи
  - Видеть всех пользователей (логин, пароль, подписка, статус)
  - Обнулять подписки
  - Видеть, кто играет

### Скрытие путей
- Обычные пользователи **не видят** папку с сурсами в Настройках
- Путь к sources виден только админам

### База данных
- SQLite файл `heltervisuals.db` хранится в Railway Volume
- Данные не теряются при перезагрузках
- Ключи, пользователи и подписки синхронизируются между всеми компьютерами

## Доступы по умолчанию:
- **Админ 1:** `Moxito` / `123123`
- **Админ 2:** `admin` / `admin123`

## Важно:
- Бесплатный тариф: 500 часов/месяц
- Если нужно больше — платный тариф $5/мес
- База данных SQLite сохраняется на Railway Volume
