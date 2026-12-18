# FU-GLIDE Student Management

## Local development

1. Copy `.env.example` to `.env` and set `MONGODB_URI` and `JWT_SECRET`.
2. Run `npm install`.
3. Run `npm run server` to start the Express API.
4. In a separate terminal, run `npm run dev` to start the Vite frontend.

Vite proxies `/api` requests to the local Express server on port 5000.

`npm run start` starts only the Express backend, as required by Render.

## Production deployment

Deploy the Vite frontend to Vercel and the Express backend to Render. The backend start command is `npm run server`.

Set the Vercel Production build environment variable `VITE_API_URL` to the Render API base URL, including `/api`, for example `https://fuglide-api.onrender.com/api`. Use the actual Render service hostname if it differs.

Configure these Render environment variables:

- `MONGODB_URI`: Atlas connection string targeting the `fuglide` database.
- `JWT_SECRET`: the existing signing secret; keep it private and unchanged.
- `CORS_ORIGINS`: `https://fuglidestudents.vercel.app` and any other exact frontend origins, comma-separated.
- `NODE_ENV`: `production`.

Render supplies `PORT` automatically. Do not expose `MONGODB_URI` or `JWT_SECRET` as Vercel `VITE_` variables. Allow the Render service's outbound network access in MongoDB Atlas.
