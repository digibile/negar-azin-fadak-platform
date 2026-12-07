# Sookar standalone web runtime

The web application is built with Next.js `output: "standalone"`. Do not launch it with `next start`; launch the generated standalone server.

From `apps/web`:

```bash
API_INTERNAL_URL=http://127.0.0.1:4000 PORT=9260 bash ./scripts/start-standalone.sh
```

The launcher locates the nested monorepo output at `.next/standalone/**/apps/web/server.js`, links the build's static assets and public directory when Next.js has not copied them, and supplies runtime API defaults for the host-based Sookar deployment. Override `API_INTERNAL_URL`, `PORT`, and `HOSTNAME` in the service environment when deploying in a different network topology.
