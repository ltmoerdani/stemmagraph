# Self-Host Backup Restore Guide (v407)

Operator document for restoring the Stemmagraph database from automatic
backup files. All commands are run on the host machine that runs
`docker compose`.

## How the Backup Works

Since v406 the server creates automatic SQLite backups through the built-in
better-sqlite3 API (online, safe while the application is running). Files appear in
the backup folder with the name `stemmagraph-backup-YYYYMMDDTHHMMSSZ.db`.
Since v407 automatic retention keeps the number of files under control.

## Environment Variables

| Variable | Default | Meaning |
|---|---|---|
| `BACKUP_DIR` | `data/backups` | Destination folder for backup files, read by the runner and by the list route from the same single source |
| `BACKUP_INTERVAL_HOURS` | `24` | Interval between automatic backups |
| `BACKUP_KEEP` | `14` | Number of backup files kept, the oldest file is deleted beyond that count |
| `BACKUP_ON_BOOT` | `false` | When `true`, one backup is run when the server starts |

## Manual Trigger

Requires a JWT of an owner account (role owner, status active):

```bash
curl -X POST http://localhost:3000/api/v1/backups \
  -H "Authorization: Bearer $JWT"
```

List of available backup files:

```bash
curl http://localhost:3000/api/v1/backups \
  -H "Authorization: Bearer $JWT"
```

## Verifying a Backup File Before Use

```bash
npx tsx scripts/verify-restore.mjs
```

This script creates a temporary test database, backs it up via production code,
then reopens the resulting file and confirms its contents are identical. A `LULUS`
output means the backup-restore path is healthy.

## Restore Steps to a Docker Volume

1. Stop the application:

```bash
docker compose stop app
```

2. Find the data volume location:

```bash
docker volume inspect stg_db
```

3. Copy the backup file into the volume as the main database. Replace the Mountpoint
   path and the backup file name to match your situation. Example:

```bash
sudo cp /var/lib/docker/volumes/stg_db/_data/stemmagraph.db /var/lib/docker/volumes/stg_db/_data/stemmagraph.db.pra-restore
sudo cp data/backups/stemmagraph-backup-20261026T084031Z.db /var/lib/docker/volumes/stg_db/_data/stemmagraph.db
```

Note: compose maps `DATABASE_URL=file:/app/data/stemmagraph.db`
so the main file name must be exactly `stemmagraph.db`.

4. Start it again and verify:

```bash
docker compose start app
curl -f http://localhost:3000/ && echo OK
```

5. Keep the `.pra-restore` file until the application is verified healthy, then delete it.

## Restore Without Docker (direct self-host process)

1. Stop the server process.
2. Copy the backup file over the path pointed to by `DATABASE_URL`
   (for example `file:./prisma/dev.db` means the file `prisma/dev.db`).
3. Run `npx prisma migrate deploy` if restoring onto a newer code version.
4. Start the server and check the health endpoint.

## Limitations

- Backups are local to the host machine (non-goal of this phase: offsite/S3).
- Backup encryption is not included yet (non-goal).
- There is no restore UI in the application; restore operations are done via the operator shell.
