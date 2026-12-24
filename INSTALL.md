# Installing Burburinho

Burburinho runs on any computer that can run a container, or Node.js 23.6 or newer. It needs no cloud account, no database server and no other service. Everything it keeps is in one folder: a SQLite database and the uploaded images.

The commands say `docker`. With Podman, write `podman` instead. `podman compose` also needs a Compose provider, such as `docker-compose` or `podman-compose`; it does not need Docker.

## Install with Compose

1. Create the settings file and open it in an editor:

   ```bash
   cp .env.example .env
   ```

2. Set `BURBURINHO_ADMIN_PASSWORD` to a long random text. `openssl rand -hex 16` makes one. Set `BURBURINHO_SECRET` to another, and `PUBLIC_URL` to the address the phones will open.

3. Start:

   ```bash
   docker compose up -d
   ```

4. Open `http://<address of this computer>:3000/app` and log in.

Compose builds the image from this folder and downloads only the official Node.js image and the npm packages in `package-lock.json`. Step 3 also works alone. The server then starts, and participants could join, but nobody can present until a password is set.

Check that it works with `docker compose ps`, which should say "healthy", or:

```bash
curl http://localhost:3000/healthz
```

**On the internet**, put a reverse proxy with HTTPS in front. It must pass WebSockets (`/ws`) and set `X-Forwarded-Proto` and `X-Forwarded-For`. Without HTTPS the password travels unprotected. If the server can be reached only through the proxy, also set `TRUSTED_PROXIES=1`.

**A ready-made image** in place of building: set `COMPOSE_FILE` and `BURBURINHO_IMAGE` as `.env.example` shows. The commands stay the same. In the `docker run` commands below, write that image in place of `localhost/burburinho`.

## Wrong passwords

After 10 wrong passwords from one address, one more is accepted every 30 seconds. The limit ends by itself. It does not touch participants, projectors or anybody already logged in.

A room often shares one address. A browser that has logged in before has an allowance of its own, so **log in on the presenting computer before the event**. A new browser may have to wait while somebody on the same network is guessing.

The limit is in memory and starts again with the server. It does not stop somebody with many addresses: the long random password does.

**Run only one copy.** Live sessions are in the memory of one server. Two copies would split a room.

## Install without Compose

```bash
docker build -t localhost/burburinho .
```

```bash
docker run -d --name burburinho --restart unless-stopped --stop-timeout 15 -p 3000:3000 --env-file .env --user 1000:1000 --read-only -v burburinho_data:/app/data localhost/burburinho
```

Leave `BURBURINHO_DB`, `STORAGE_PATH`, `HOST` and `PORT` out of `.env` here. `--env-file` takes quotes literally, so write the values without them.

Without any container:

```bash
npm ci && npm run build && npm start
```

`npm start` reads the environment, not `.env`. See the end of `.env.example`.

## Where the data is

| | Place |
|---|---|
| Compose or `docker run`, as above | The volume `burburinho_data`, at `/app/data` in the container |
| With `BURBURINHO_DATA=/srv/burburinho` | That folder. It must exist and belong to user 1000 |
| Without a container | `data/` in this folder, or the paths in `BURBURINHO_DB` and `STORAGE_PATH` |

The volume survives restarts, updates and a removed container. `docker compose down` keeps it. **`docker compose down --volumes` deletes it.**

If a path you chose is missing or cannot be written, the server does not start and says which one. It never saves somewhere else instead. At every start it names the database it uses. "New database" on an existing installation means the right disk is not mounted.

## Back up

Do it when no session is running. The server is stopped for a few seconds, so that the copy is complete.

**Keep backups outside this folder**, which is a Git repository and the source of the image. Git and the image build ignore `.tgz`, `.tar.gz` and `burburinho-backup*`, but that is only a safety net. Best is another computer or disk.

```bash
mkdir -p ~/burburinho-backups && chmod 700 ~/burburinho-backups
```

```bash
docker compose stop
```

```bash
docker run --rm --user 1000:1000 -v burburinho_data:/app/data localhost/burburinho tar -czf - -C /app/data . > ~/burburinho-backups/burburinho-backup.tgz
```

```bash
docker compose start
```

- The next backup replaces this file. Rename it, for example with the date, to keep several.
- The archive has the database and the images. With an own folder, write it in place of `burburinho_data`.
- If `STORAGE_PATH` is elsewhere, copy that folder too.
- Keep a copy of `.env` in a safe place, apart from the archive. It contains the password.
- Do not copy `burburinho.db` alone while the server runs. The newest data may still be in the `-wal` file beside it.
- The archive contains names and answers of people. Protect it accordingly.

## Restore

This replaces everything in the volume. Make a backup of the present state first.

```bash
docker compose down
```

```bash
docker run --rm -i --user 1000:1000 -v burburinho_data:/app/data localhost/burburinho sh -c 'cat > /app/data/.restore.tgz && tar -tzf /app/data/.restore.tgz > /dev/null && rm -rf /app/data/burburinho.db* /app/data/uploads && tar -xzf /app/data/.restore.tgz -C /app/data && rm /app/data/.restore.tgz' < ~/burburinho-backups/burburinho-backup.tgz
```

```bash
docker compose up -d
```

**On a new computer**, run `docker compose up -d` and then `docker compose down` once, so that the image and the volume exist.

The archive is checked before anything is deleted. Try a restore once on another computer: a backup counts only after that.

## Update

Not during a session: phones reconnect by themselves, but the room sees a short pause. Back up first, then:

```bash
docker compose up -d
```

Compose builds the new source by itself. With a ready-made image, change `BURBURINHO_IMAGE` first.

The database is extended when needed, and the previous version can still open it.

## An installation from before

Nothing has to change. `BURBURINHO_DB` works as before, and the images stay in `uploads` beside the database.

- **`docker run` with a volume:** the same command still works. The image starts as the administrator user unless told otherwise.
- **Changing to the ordinary user**, as `compose.yaml` does: the files belong to the administrator. Give them to the new user once, with your own volume name:

  ```bash
  docker run --rm --user 0 -v burburinho-data:/app/data localhost/burburinho chown -R 1000:1000 /app/data
  ```

- **Moving the old volume to Compose:** back it up with its old name, then restore it as above.
- **An own `BURBURINHO_DB`:** its folder must exist. Earlier versions created it.

## When it does not start

| Message | What to do |
|---|---|
| `the folder … does not exist` | The disk is not mounted, or the path is wrong |
| `… cannot be written by this user` | Give the folder and everything in it to user 1000, or set `BURBURINHO_USER` |
| `the database … could not be opened` | The file is damaged or is not a database. Restore a backup |
| `cannot listen on port` | Another program uses the port |
| `This version supports only "sqlite"` | Remove `DATABASE_PROVIDER`. PostgreSQL is planned, not available |
