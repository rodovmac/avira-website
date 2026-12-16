# Avira development workflow

This repository is the source of truth for Avira's website, administrator panel, and WhatsApp relay. Work independently within the user's requested scope.

`main` must correspond to the deployed website. Put not-yet-deployed feature work in a separate branch; commit and push it there. Do not silently replace `main` with a newer, un-deployed variant. After an authorized deployment is verified, merge the matching tested change into `main`. Save-only requests remain on their feature branch.

## Preserve existing work

Before editing, run `git status --short`, inspect relevant diffs, fetch `origin`, and compare the current branch with its upstream. Preserve uncommitted user changes. Never discard work, reset a branch destructively, or force-push. Resolve diverged histories without overwriting user work.

## Complete every change

Make website changes in this repository, not in a temporary source copy. Run relevant checks, commit the completed scoped changes with a descriptive message, and push to GitHub. Verify that the remote branch contains the resulting commit. Report any authentication, permission, or push failure explicitly; do not claim a push succeeded without verification.

For administrator changes run `npm ci` and `npm test` in `deploy/admin`. For relay changes run `npm ci` and `npm test` in `deploy/whatsapp`. For main website changes install from the root lockfile, run the Next.js production build and TypeScript checks. Reuse installed dependencies when their lockfile has not changed. Verify affected user flows and access-control boundaries.

## Protect private runtime data

Never commit credentials, environment values, SSH keys, OAuth secrets, WhatsApp browser profiles, session cookies, databases, personal media uploads, logs, or generated dependencies. Runtime data belongs outside the checkout. Keep the separate main website, administrator, and relay data directories intact.

## Deployment

Read `DEPLOYMENT.md` before deploying. GitHub pushes do not automatically update the live Oracle server. Deploy only the tested intended component using a versioned release and preserve its runtime data, environment, and rollback path. Record which commit was deployed. Do not describe CI passing as evidence that a deployment occurred.
