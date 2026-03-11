# Stormcrow Brewery Web App

This app is a Vite + React single-page application with these routes:

- `/`
- `/login`
- `/stormcrow`

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```

Build output is generated in `dist/`.

## Deploy To Vercel

`vercel.json` is included so direct visits to SPA routes like `/login` and `/stormcrow` resolve to `index.html`.

Recommended Vercel settings:

- Framework Preset: `Vite`
- Root Directory: `tablefor4 landing`
- Build Command: `npm run build`
- Output Directory: `dist`

## Deploy To Render

`render.yaml` is included for static deployment with SPA rewrites.

Recommended Render settings:

- Service Type: `Static Site`
- Root Directory: `tablefor4 landing`
- Build Command: `npm install && npm run build`
- Publish Directory: `dist`

## Downloadable Version

If you want a downloadable deliverable instead of hosting, run `npm run build` and zip the contents of `dist/`.
