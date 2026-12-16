# Avira Oracle pilot

Base source: Avira v3, Git commit `2ee3e49f27f68127c17678172aa942d65ee79f59`.
The standalone application uses Node.js 24, a persistent SQLite database, and private files on the VM. The same application routes and pilot chat modes are retained.

## Build on Linux x86-64

Use Node.js 24 and npm. From the source directory:

```sh
npm run install:ci
NEXT_TELEMETRY_DISABLED=1 ./node_modules/.bin/next build --webpack
./node_modules/.bin/tsc --noEmit
mkdir -p .next/standalone/.next .next/standalone/deploy
cp -a .next/static .next/standalone/.next/
cp -a public drizzle .next/standalone/
cp -a deploy/oracle .next/standalone/deploy/
tar -C .next/standalone -czf avira-oracle-linux-x64.tar.gz .
```

## Install on avira-web

Connect from the authorized ASUS computer using the existing SSH key and the existing pinned host-key file. Keep SSH access limited to the already authorized sources. Install Node.js 24 at a system-wide path and Nginx on the VM. Create an `avira` system account, extract the archive to a release directory under `/opt/avira/releases` owned by root, and make `/opt/avira/current` point to that release. The service runs as the unprivileged `avira` user and creates its own `/var/lib/avira` state at first start.

Install `deploy/oracle/avira.service` as `/etc/systemd/system/avira.service`. Configure `/etc/avira/pilot.env` with root-only permissions. The installed service runs the idempotent schema migration before each start. The migration targets a new pilot database and leaves existing unrelated files alone.

Set `AVIRA_PUBLIC_ORIGIN` to the exact test HTTPS origin. For an already owned domain, point its test record to this VM; alternatively obtain an IP certificate if the selected OIDC provider accepts that HTTPS callback. Register the exact callback `<AVIRA_PUBLIC_ORIGIN>/auth/callback` with the selected provider. Configure issuer URL, client ID, client secret, token authentication method, and at least three synthetic test subjects from that issuer. Put credentials directly into the protected environment file. The allowlist is a JSON array of exact OIDC subject strings. Only invited subjects get sessions.

Set up the HTTP ACME webroot before requesting a certificate. Obtain a publicly trusted cert, substitute the test host and certificate paths in the example Nginx config, validate with `nginx -t`, and reload Nginx. Enable automatic renewal and reload. Allow ingress TCP 80/443 for the test endpoint in the VM's network as needed. Keep Node bound to `127.0.0.1:3010`. Start with `systemctl daemon-reload` and `systemctl enable --now avira`.

## Pilot verification

Check HTTPS and `/api/health`. Sign in with the seller, buyer, and independent third account. Confirm sign-out and expired sessions deny access. Check the catalogue and room-photo preview. Save a synthetic listing, a private JPEG, and buyer/artist addresses. Verify persistence after restart. Use one invite in each mode, send messages both ways, confirm a third account cannot join an occupied invite or get the conversation or file, and confirm anonymous messages accept only approved phrases. Exercise two active sessions at the same time and record `systemctl show avira -p MemoryCurrent -p MemoryPeak` plus application errors.

Use synthetic data. For a recovery rehearsal during a test maintenance window, stop Avira, run `node deploy/oracle/backup.mjs /path/to/new-backup` with the service's data directory in `AVIRA_DATA_DIR` and an account that can read it, and restart. Copy the database and media into a separate empty recovery data directory, set its permissions for the service user, start the verification instance on a separate loopback port, and check the records and objects. Keep HTTPS, production data migration and any DNS switch as separate operations; only switch the live site after owner approval.
