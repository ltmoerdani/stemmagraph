# Stemmagraph Self-Host Guide (Docker)

This guide explains how to run Stemmagraph on your own server with Docker. Deployment pattern reference: the Gramps Web documentation, https://www.grampsweb.org/install_setup/deployment/ (accessed 14 October 2026).

## Prerequisites

- Docker Engine and Docker Compose v2 installed on the host.
- Port 3000 available for the application service.
- Note that the image is built with `node:22-alpine` and the database uses SQLite through Prisma.

## Running

```sh
docker compose up -d --build
```

That command builds a multi-stage image, then runs migrations (`npx prisma migrate deploy`) before the server comes up. The application serves at `http://<host>:3000`. Alternative without typing compose directly: `npm run docker:build` then `npm run docker:up`.

## Configuration and Persistence

`docker-compose.yml` sets `DATABASE_URL=file:/app/data/stemmagraph.db`. The database file lives inside a named volume `stg_db` mounted to `/app/data`, so data stays intact when the container is stopped, updated, or rebuilt. Change the `environment` line in compose if you need to point at another location.

## v178-ii Changes: Non-root, Healthcheck, and tini

Since v178-ii, the container runs as the `node` user, not root. The main process is started by `tini` as PID 1 so stop signals from Docker are forwarded to Node and the container shuts down cleanly. The image also carries a HEALTHCHECK that requests `http://127.0.0.1:3000/` every 30 seconds (5 second timeout, 30 second start-period, declared unhealthy after 3 failures). Any HTTP status counts as alive because this healthcheck only tests that the server process responds.

How to verify:

```sh
docker inspect --format '{{json .State.Health}}' $(docker compose ps -q app)
```

A new container starts as `starting`, then becomes `healthy` after the first successful request. If it stays `unhealthy`, check the logs via `docker compose logs app`.

Volume ownership: the `/app/data` directory in the image is owned by `node:node`, so a fresh `stg_db` volume inherits that ownership on first use and the Prisma migration can write the SQLite file. Volumes created by older installations are already owned by root; fix this once after upgrading:

```sh
docker compose down
docker run --rm -v stg_db:/data alpine chown -R node:node /data
docker compose up -d
```

## Security Warning: HTTPS is Mandatory for Public Access

Running Stemmagraph on a public network without HTTPS is NOT safe. Without encryption, login credentials and family silsilah (genealogy) data travel as plain text and can be intercepted. The same pattern is asserted in the Gramps Web deployment documentation. For public access, put a reverse proxy in front of the application (for example Caddy or nginx) and issue a Let's Encrypt certificate for your domain, then restrict compose to serve only on localhost or the internal network until TLS is in place.

## Backup

The `stg_db` volume holds a single SQLite file, so a backup only needs to copy its contents:

```sh
docker run --rm -v stg_db:/data -v "$PWD":/backup alpine tar czf /backup/stg_db-backup.tar.gz -C /data .
```

Store the archive produced by that command in a location separate from the server. Restore by unpacking the archive into the same volume.

### Automatic backup via scripts/backup-db.mjs

Besides copying the volume manually, the repo provides a backup script that uses the built-in `db.backup` command of better-sqlite3, so it is safe against transactions that are still running. The script reads `DATABASE_URL` (fallback `file:./prisma/dev.db`) and writes the result to a `.backup` folder at the same level as the database file, named `stemmagraph-<YYYYMMDD-HHmmss>.db`.

Run it once manually or install a daily cron at 02:00:

```sh
0 2 * * * node scripts/backup-db.mjs
```

Retention is handled manually: delete old `.backup` files as needed, for example keep the 7 newest with `ls -1 .backup/*.db | head -n -7 | xargs rm -f`. The `selectBackupsToKeep` function in `src/lib/server/backup-plan.ts` can be used as a reference for the newest-N retention order.

Note on why not litestream: litestream replication relies on WAL, which does not work reliably on network FS (NFS and similar). Periodic backup via `db.backup` produces an intact SQLite file that is safe to copy to any network storage.

## Architecture Notes

The following comparison comes from research notes of 14 October 2026 (Sena's research session on Gramps Web and webtrees). Gramps Web deploys three services at once: the application, celery for background jobs, and valkey as a message broker, because its database needs a task queue. Webtrees runs on PHP with MySQL and its guide mentions around five database setup steps. Stemmagraph uses SQLite so a single service is enough: application and database live in one container with one volume, migrations run automatically on start, and there is no redis or celery to operate. This choice simplifies self-hosting for families or small institutions that manage their own server.
