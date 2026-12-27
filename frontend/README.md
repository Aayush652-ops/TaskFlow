# TaskFlow Frontend

React and Vite. Requires Node.js 22.22 or newer.

```sh
cd frontend
npm install
npm run dev      # http://localhost:5173
```

Start the backend too (`npm start` in `backend/`); the sidebar shows whether it is reachable.

| Command           | Does                                |
| ----------------- | ----------------------------------- |
| `npm run dev`     | Development server with hot reload  |
| `npm run build`   | Production build in `dist/`         |
| `npm run preview` | Serves the production build locally |
| `npm run lint`    | Lints the code                      |

## Signing in

Create an account on the first visit. The session is kept until the tab is closed or the
login token expires (1 hour).

## Configuration

See `.env.example`. To change a value, copy it to `.env.local`, then restart the dev server.

## Structure

```
src/
  components/  Shared UI: layout, sidebar, cards
  pages/       One component per route
  services/    Calls to the backend; api.js is the shared fetch wrapper
  hooks/       Reusable React hooks
  utils/       Date and task helpers
  styles/      Design tokens and CSS
```

## Deploying

Build with `npm run build` and serve `dist/`. Configure the host to return `index.html`
for unknown paths, so that reloading `/tasks` works. Set `VITE_API_URL` at build time,
unless the host forwards `/api` to the backend.
