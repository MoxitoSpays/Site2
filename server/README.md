# HelterVisuals Server

## Установка зависимостей

```bash
npm install
```

## Запуск сервера

```bash
npm start
```

Сервер запустится на `http://localhost:3000`

## Админ-аккаунт

- Логин: `Moxito`
- Пароль: `123123`

Также доступен стандартный админ:
- Логин: `admin`
- Пароль: `admin123`

## API Endpoints

### Auth
- `POST /api/auth/register` - Регистрация
- `POST /api/auth/login` - Вход
- `POST /api/auth/logout` - Выход
- `POST /api/auth/heartbeat` - Обновление статуса
- `GET /api/auth/me` - Текущий пользователь
- `POST /api/auth/update-credentials` - Изменение логина/пароля

### Keys
- `POST /api/keys/activate` - Активация ключа
- `POST /api/keys/create` - Создание ключей (админ)
- `GET /api/keys/list` - Список ключей (админ)

### Admin
- `GET /api/admin/users` - Список пользователей (админ)
- `POST /api/admin/reset-subscription` - Сброс подписки (админ)

## База данных

Используется SQLite. Файл базы: `heltervisuals.db` (создаётся автоматически)