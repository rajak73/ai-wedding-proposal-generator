# Production Deployment Guide

This guide details the step-by-step process of deploying the **AI Wedding Coverage Proposal Generator** to production:
- **Backend**: Deployed to **Render**
- **Frontend**: Deployed to **Vercel**

---

## Part 1: Backend Deployment on Render

Render is ideal for hosting Node.js Express APIs.

### 1. Set Up Code Repository
Ensure your project is pushed to a Git repository (e.g. GitHub or GitLab). It is recommended to put the backend in its own repository, or use Render's Monorepo support (setting the **Root Directory** as `backend`).

### 2. Create Render Web Service
1. Log in to your **Render Dashboard** ([dashboard.render.com](https://dashboard.render.com/)).
2. Click **New +** and select **Web Service**.
3. Connect your Git repository.
4. Configure the Web Service settings:
   - **Name**: `thereelshoot-proposal-api`
   - **Environment**: `Node`
   - **Root Directory**: `backend` (if in a monorepo, otherwise leave blank)
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: Select the **Free** tier (or higher)

### 3. Configure Environment Variables
In the Render Web Service settings, navigate to the **Environment** tab and add the following variables:

| Key | Value | Description |
| :--- | :--- | :--- |
| `GROQ_API_KEY` | *(from console.groq.com)* | Required for AI generation. |
| `MYSQL_HOST` / `MYSQL_PORT` / `MYSQL_USER` / `MYSQL_PASSWORD` / `MYSQL_DATABASE` | *(your MySQL provider)* | Production database. Without it the backend falls back to a local JSON file that Render deletes on every deploy/restart. |
| `API_ACCESS_TOKEN` | *(a long random string)* | Required: without it every `/api` request is refused with 503. Protects the saved client proposals and your Groq quota. Share it only with studio staff; the frontend asks for it once per browser. |
| `CORS_ORIGIN` | `https://your-app.vercel.app` | Required when the frontend calls the Render URL directly: your Vercel URL (comma-separated if several). Without it browsers on other origins are refused. |
| `GENERATE_RATE_LIMIT_PER_HOUR` | `20` | Optional per-IP limit on AI generations. |

Render sets `PORT` automatically.

4. Click **Save Changes** and Render will trigger a deployment. Copy the generated Web Service URL (e.g. `https://thereelshoot-proposal-api.onrender.com`).

---

## Part 2: Frontend Deployment on Vercel

Vercel is perfect for hosting high-performance Vite React static frontends.

### 1. Add Vercel Rewrite Configuration
To route API requests correctly in production without facing CORS issues or changing frontend fetch paths, we utilize a `vercel.json` rewrite file in the frontend folder.

Create a file named `vercel.json` inside the `frontend` directory:
```json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://thereelshoot-proposal-api.onrender.com/api/:path*"
    },
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ]
}
```
*Note: Replace `https://thereelshoot-proposal-api.onrender.com` with the actual Render URL obtained in Part 1.*

### 2. Create Vercel Project
1. Log in to your **Vercel Dashboard** ([vercel.com](https://vercel.com/)).
2. Click **Add New** -> **Project**.
3. Import your Git repository.
4. Configure Project settings:
   - **Framework Preset**: `Vite` (Vercel detects this automatically)
   - **Root Directory**: `frontend` (if in a monorepo, click Edit and select `frontend`)
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
5. Click **Deploy**.
6. Once deployed, Vercel will provide you with a production URL (e.g. `https://thereelshoot-proposal.vercel.app`).

---

## Part 3: Production MySQL

1. Create a MySQL 8 database with any provider (for example Railway, Aiven, PlanetScale-compatible MySQL, or your own server).
2. Put its connection details in the `MYSQL_*` variables on Render.
3. On startup the backend connects and creates the `proposals` table if it doesn't exist (see `schema.sql` and `database_schema.md`). The server only starts accepting requests after this step, so no proposals are written to the temporary local file by mistake.
4. Check the Render logs for `MySQL Database connected successfully.` If you see `Falling back to local file DB`, the connection settings are wrong and history will be lost on the next deploy.
