# AI Wedding Coverage Proposal Generator - thereelshoot

A full-stack tool for **thereelshoot** (a wedding photography and videography studio) to generate personalised wedding coverage proposals with AI, keep a history of them, see simple analytics and export a branded PDF.

## Stack

| Part | Technology |
| :--- | :--- |
| Frontend | React 19 + Vite, Tailwind CSS v4, html2pdf.js (deployed on Vercel) |
| Backend | Node.js (>= 18) + Express 4 (deployed on Render) |
| AI | [Groq](https://console.groq.com) chat completions, model `llama-3.1-8b-instant`, JSON mode |
| Database | MySQL (`proposals` table, created automatically). If MySQL can't be reached, the backend falls back to a local JSON file (`backend/mockDb.json`, development only) |

## Features

1. **AI proposal engine**: four sections (photographer introduction, event-by-event coverage plan, what to expect, pre-wedding concept) returned as structured JSON.
2. **Tabs with copy-to-clipboard** for each section and a **branded PDF export**.
3. **Proposal history**: searchable list of saved proposals that can be reopened.
4. **Analytics dashboard**: total proposals, most popular package and city, 7-day trend.
5. **Honest failures**: if generating or saving fails, staff see the reason with a Retry button and the form keeps what they typed. The app never shows or saves a made-up proposal.

## Folder structure

```
ai-wedding-proposal-generator/
├── backend/
│   ├── app.js                  Express app (routes, CORS, auth, rate limits, error handler)
│   ├── server.js               Starts the server after the database is initialised
│   ├── config/db.js            MySQL pool + table creation, local-file fallback switch
│   ├── controllers/            Proposal + analytics handlers
│   ├── routes/                 /api routes
│   ├── services/groqService.js Groq prompt + response normalisation
│   ├── middleware/             Access-token check, rate limiting
│   ├── utils/                  Validation, local JSON database
│   ├── tests/                  node:test API tests
│   └── .env.example
├── frontend/
│   ├── src/ (App.jsx, components/)
│   ├── vercel.json             /api rewrite to the Render backend + SPA fallback
│   └── .env.example
├── schema.sql / database_schema.md
└── deployment_guide.md
```

## Setup

### Prerequisites
- Node.js >= 18
- A Groq API key
- MySQL 8 (optional for local development: without it the backend uses `backend/mockDb.json`)

### Backend
```bash
cd backend
cp .env.example .env     # fill in GROQ_API_KEY and the MYSQL_* values
npm install
npm run dev              # http://localhost:5002
```

### Frontend
```bash
cd frontend
cp .env.example .env     # VITE_API_BASE_URL, default http://127.0.0.1:5002/api
npm install
npm run dev              # http://localhost:5173
```

## Environment variables (backend)

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `GROQ_API_KEY` | yes | Groq API key used by `/api/generate`. |
| `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE` | for MySQL | Connection settings. The `proposals` table is created on startup. |
| `USE_LOCAL_DB` | no | `true` skips MySQL and always uses the local JSON file. |
| `API_ACCESS_TOKEN` | yes | Every `/api` request needs `Authorization: Bearer <token>`. The frontend asks for this key once and remembers it in the browser. When unset, `/api` answers 503: the saved proposals hold clients' personal details, so the API never runs open. For local development any value works. |
| `CORS_ORIGIN` | yes, if the frontend calls the backend directly | Comma-separated allowed frontend origins, e.g. `https://ai-wedding-proposal-generator.vercel.app`. Unset = no cross-origin browser access. |
| `GENERATE_RATE_LIMIT_PER_HOUR` | no | Per-IP limit for `/api/generate` (default 20). |
| `API_RATE_LIMIT_PER_15_MIN` | no | Per-IP limit for all `/api` routes (default 300). |
| `PORT` | no | Default 5002. |

## API

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/generate` | Generate a 4-section proposal with Groq. Invalid input returns 400. |
| `POST` | `/api/proposals` | Save a generated proposal (MySQL or local file). |
| `GET` | `/api/proposals` | List saved proposals, newest first. |
| `GET` | `/api/analytics` | Totals, most popular package/city, 7-day trend. |

All `/api` routes require the access token and are rate limited per IP. `GET /` is an open health check.

## Tests

```bash
cd backend
npm test    # node:test; uses a temporary local JSON database and a stubbed Groq call
```

## Deployment

See [deployment_guide.md](deployment_guide.md) (Render backend + Vercel frontend).
