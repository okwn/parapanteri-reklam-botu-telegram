# PReklamBildiri

Ad notification/publishing bot. Admins create ad campaigns from the dashboard and the bot posts configured ad messages to Telegram groups at configured intervals.

## Quick Start

```bash
# Install dependencies
pnpm install

# Generate Prisma client
pnpm db:generate

# Run database migrations
pnpm db:migrate

# Start development servers (API, Web, Worker, Bot in parallel)
pnpm dev

# Build for production
pnpm build

# Start production servers
pnpm start
```

## Production Deployment

### Prerequisites
- Docker & Docker Compose v2 installed
- Ubuntu 24.04 server
- Domain pointing to server

### Setup

```bash
# 1. Clone and enter directory
cd ppreklambildiri

# 2. Copy and fill environment
cp .env.example .env
nano .env

# 3. Build and start all services
docker compose -f docker-compose.prod.yml up -d --build

# 4. Run migrations
./scripts/migrate.sh

# 5. Verify health
curl http://localhost:4201/health

# 6. Backups (manual)
./scripts/backup.sh
```

### Backup & Restore

```bash
# Backup
./scripts/backup.sh

# Restore
./scripts/restore.sh
```

### Port Reference

| Service | Internal | External |
|---------|----------|----------|
| API | 4201 | 4201 |
| Web | 4202 | via nginx |
| Worker | 4203 | 4203 |
| PostgreSQL | 5432 | 5442 |
| Redis | 6379 | 6382 |

## Architecture

```
apps/
├── api/     # Fastify REST API
├── bot/     # Telegraf Telegram bot (broadcast commands)
├── web/     # React admin dashboard
└── worker/  # BullMQ worker for scheduled posting

packages/
└── shared/  # Zod schemas and shared types
```

## Environment Variables

Copy `.env.example` to `.env` and configure:

```bash
NODE_ENV=development
PORT=4201
DATABASE_URL=postgresql://postgres:postgres@localhost:5442/ppreklambildiri?schema=public
REDIS_URL=redis://localhost:6382/0
TELEGRAM_BOT_TOKEN=your_bot_token_here
JWT_SECRET=your-super-secret-jwt-key-min-32-chars-here
JWT_EXPIRES_IN=7d
CORS_ORIGIN=http://localhost:4202
WORKER_PORT=4203
```

## Docker Services

Start PostgreSQL and Redis:

```bash
docker compose up -d
```

Ports:
- PostgreSQL: 5442
- Redis: 6382

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Health check |
| GET | `/api/v1/campaigns` | List campaigns (paginated) |
| GET | `/api/v1/campaigns/:id` | Get single campaign |
| POST | `/api/v1/campaigns` | Create campaign |
| PATCH | `/api/v1/campaigns/:id` | Update campaign |
| PATCH | `/api/v1/campaigns/:id/status` | Update status |
| DELETE | `/api/v1/campaigns/:id` | Delete campaign |
| GET | `/api/v1/posts` | List posts (paginated) |
| GET | `/api/v1/posts/:id` | Get single post |
| POST | `/api/v1/posts/:id/retry` | Retry failed post |
| POST | `/api/v1/posts/:id/cancel` | Cancel pending post |

## Bot Commands

- `/start` - Welcome message
- `/status` - Check bot status

## Development

```bash
# Run only API
pnpm --filter api dev

# Run only bot
pnpm --filter bot dev

# Run only web
pnpm --filter web dev

# Run only worker
pnpm --filter worker dev

# Type check all
pnpm typecheck

# Lint all
pnpm lint
```

## Production

```bash
# Build all apps
pnpm build

# Start each service
pnpm --filter api start
pnpm --filter bot start
pnpm --filter web preview
pnpm --filter worker start
```

## Tech Stack

- **API**: Fastify + Prisma + PostgreSQL
- **Bot**: Telegraf + Prisma
- **Web**: React + Vite + TailwindCSS
- **Queue**: BullMQ + Redis (worker)
- **Schema**: Zod (shared validation)

## Campaign Flow

1. Admin creates a campaign via the dashboard
2. Campaign can be scheduled (ONCE, RECURRING, INTERVAL)
3. Worker picks up scheduled jobs and posts ads via Telegram API
4. Posts are tracked (PENDING, SENT, FAILED)
5. Failed posts can be retried from the dashboard