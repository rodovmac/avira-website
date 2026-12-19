# Avira deployment

The Avira gallery is hosted on an Oracle Linux VM, behind Nginx:

- Visitor website: https://avira-art.com/
- Administrator panel: https://avira-art.com/admin/
- Test artist: https://avira-art.com/artists/rodov-grigory/

## Domain migration on 2026-12-19

Porkbun serves an apex A record for the Oracle VM and a www CNAME to avira-art.com. The website and administrator service share AVIRA_PUBLIC_ORIGIN=https://avira-art.com in /etc/avira/pilot.env. Google OAuth uses https://avira-art.com/auth/callback.

Use deploy/oracle/avira-art.conf for the gallery and www redirect, and avira-legacy.conf for the old avira-test.dynv6.net redirect. Keep both certificates renewing via avira-certbot-renew.timer with webroot /var/www/avira-acme. The avira-art-http.conf file was only used for initial certificate issuance and must stay disabled after cutover. Keep the existing Nginx callback map and login rate limit in place.

## Components and current installation

| Component | Source | Runtime |
| --- | --- | --- |
| Website | `app/`, `components/`, `lib/`, `db/`, `drizzle/` | Next.js standalone, `avira.service`, loopback 3010, `/opt/avira/current` |
| Administrator and moderation | `deploy/admin/` | Independent Node.js service, `avira-admin.service`, loopback 3011, `/opt/avira-admin/current` |
| WhatsApp relay | `deploy/whatsapp/` | Windows ASUS, Node.js and Chrome; separate saved WhatsApp session |

The VM uses copied release directories, not Git checkouts. The `main` branch has been aligned with the visitor website at the address above. The website runs release `5e319a9a64be243669c19d0f387340a9c804a267`; the administrator service runs release `20261216-v2`, version 1.1.0. The test artist page is served by the administrator service.

The not-yet-deployed catalogue WhatsApp-button integration is preserved in branch `development/whatsapp-catalog`. It is intentionally absent from the live catalogue and from `main`. The running relay and the WhatsApp link on the test artist profile are separate, already working components.

`deploy/oracle/live-baseline.json` records checksums taken from the running server. After a production build, `python scripts/verify-live-baseline.py` verifies the homepage's public markup, the stylesheet, public assets and administrator source against that captured baseline. Build-specific JavaScript names differ between build environments; this comparison does not claim binary identity of complete builds or verify browser hydration.

The legacy `.openai/hosting.json` identifies the original Sites project. It does not connect this GitHub repository to the Oracle deployment.

## GitHub Pages

https://rodovmac.github.io/avira-website/ redirects to the visitor website. Publish only the static entry page from the root of the gh-pages branch. After committing changes to deploy/github-pages on main, run:

    git subtree push --prefix=deploy/github-pages origin gh-pages

Verify the published HTML and the destination. The gallery, sign-in and APIs run on Oracle.

## What a push does

Pushing saves source to the GitHub repository and runs the configured GitHub Actions checks. It does **not** update the live website, administrator service, or running Windows relay. No deployment webhook, runner, or GitHub Actions deployment credentials have been configured by this setup.

To make pushes deploy automatically, a separate deployment workflow and restricted server access must be configured, including environment configuration, release backups, health checks, and rollback. Keep deployment credentials in GitHub environment secrets and on the server, never in Git. Changing the website hostname also requires DNS, HTTPS, and Google OAuth callback updates.

## Manual deployment

Use the checked-in commit as the input to each release. Build the main Next.js service on Linux following `deploy/oracle/README.md`. Prepare administrator dependencies on Linux following `deploy/admin/README.md`; do not copy Windows `node_modules` to Linux.

Before switching a service, back up its database and uploaded media, preserve its environment file, create a versioned release directory, and retain the previous release. Switch the corresponding `current` symlink only after checks pass. Verify the service, HTTPS routes, access controls, and relevant user flows. Save the deployed Git commit SHA alongside the release.

The WhatsApp process currently runs from the earlier extracted source directory. Moving that running process to the repository is a separate operational step: stop only the Avira instance, use the same external state and routing configuration, restart from this checkout, and verify the linked business number. Never move or commit its authentication profile into Git.

Private state currently lives outside the source tree in `/var/lib/avira`, `/var/lib/avira-admin`, protected `/etc/avira` files, and `%LOCALAPPDATA%\Avira\WhatsApp` on Windows. These paths are not repository content.
