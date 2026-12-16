# Avira

Avira is an art marketplace pilot for Israel, with a gallery, artist profiles, administrator moderation, and a WhatsApp messaging relay. This repository is the source of truth for future website changes.

**Live website:** https://avira-test.dynv6.net/

**Source repository:** https://github.com/rodovmac/avira-website

`main` corresponds to the deployed website. The newer, un-deployed catalogue WhatsApp integration is preserved in `development/whatsapp-catalog`. The test artist's WhatsApp link and the administrator service remain part of the current installation. GitHub displays source files; visitors use the live website link above.

## Source layout

- `app/`, `components/`, `lib/`, `db/`, `drizzle/`: the website, authentication, catalogue, private records, and chat.
- `public/`: authored demonstration images and static assets.
- `deploy/admin/`: the separately deployed administrator panel, artist registry, photo and video moderation, version history, and audit log.
- `deploy/whatsapp/`: the separate WhatsApp relay and its routing tests.
- `deploy/oracle/`: Linux standalone deployment and migrations for the website.
- `docs/`: project requirements and the preserved starter documentation.

## Development

Use Node.js 24. Install the root dependencies with `npm ci`, then use `npm run dev` for the configured development runtime. `docs/starter-runtime.md` documents the inherited Vinext tooling. The Oracle production build uses `npx next build --webpack` and `npx tsc --noEmit`.

The administrator and relay have separate package manifests and lockfiles. In each directory, run `npm ci` and `npm test`. For installing relay dependencies without downloading a separate browser, set `PUPPETEER_SKIP_DOWNLOAD=true`; configure an existing Chrome path at runtime.

Do not start either authenticated service against production state as a development preview. Administrator tests use isolated temporary databases and generated files. The website and the administrator use real Google OIDC in deployment.

## Source control and deployment

Read `AGENTS.md` before editing. Preserve existing changes, test the affected components, commit each completed change, push it to GitHub, and verify the remote commit. Never store secrets or runtime state in this repository.

Read `DEPLOYMENT.md` for the existing server layout. GitHub Actions checks the source; a push does not deploy the live website automatically. The deployed website, administrator service, and Windows relay are separate runtimes with external data and configuration.
