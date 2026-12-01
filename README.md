# NEO-4-FLIX

Movie recommendation engine: Neo4j graph database, Spring Boot microservices, Angular
frontend, all running in Docker. How the parts fit together: [docs/architecture.md](docs/architecture.md).

| Part | What it does |
|---|---|
| `frontend` | nginx: serves the Angular app over HTTPS and forwards `/api` to the gateway. The only published container |
| `api-gateway` | Checks the JWT, routes `/api/**` to the services ([ADR 0001](docs/adr/0001-jwt-at-gateway.md)) |
| `user-service` | Register, login, 2FA, profile |
| `movie-service` | Movies, genres, search, watchlist |
| `rating-service` | Ratings |
| `recommendation-service` | Recommendations (Neo4j Graph Data Science) |
| `neo4j` | Neo4j 5.26 Community + GDS 2.13 |
| `neo4j-init` | One-shot: loads the schema and the demo data, then exits |

## Requirements

- Docker with Docker Compose v2 (`docker compose version`). Nothing else is needed on the
  machine. Get the repository with `git clone` or as a ZIP from GitHub.
- Internet on the first start (images, Maven and npm packages, the GDS plugin).

## Start

```bash
git clone https://github.com/Jaouhar-Yossef/NEO-4-FLIX.git
cd NEO-4-FLIX
cp .env.example .env
docker compose up -d --build --wait
```

The placeholder values in `.env` work as they are for a local test. For anything real,
change `NEO4J_PASSWORD` and `JWT_SECRET` (at least 32 characters, for example
`openssl rand -base64 48`).

The first start takes a few minutes: it builds the images, and Neo4j downloads the GDS
plugin (internet needed). `--wait` returns when every container is healthy. Check with:

```bash
docker compose ps -a
```

All services show `healthy`; `neo4j-init` shows `Exited (0)`, which is normal (it only
loads the data).

| Open | Address |
|---|---|
| The app | https://localhost:8443 (http://localhost:4200 redirects there) |
| The API (Postman, curl) | https://localhost:8443/api |
| Neo4j Browser | http://127.0.0.1:7474, user `NEO4J_USERNAME` (`neo4j`), password `NEO4J_PASSWORD` from `.env` |

Only nginx publishes ports (4200 and 8443). Neo4j listens on `127.0.0.1` only; the gateway
and the services cannot be reached from outside Docker.

## HTTPS certificate

Without any certificate files, nginx generates a self-signed certificate for `localhost`
at start ([ADR 0002](docs/adr/0002-local-https-certificates.md)). The browser shows one
warning ("not secure" / "not private"): accept it once. The connection is still encrypted
(TLS 1.2 / 1.3).

Optional, for a trusted certificate on your own machine: install
[mkcert](https://github.com/FiloSottile/mkcert), then from the repository root:

```bash
mkcert -install
mkdir -p certs/local
mkcert -cert-file certs/local/localhost.pem -key-file certs/local/localhost-key.pem localhost 127.0.0.1
docker compose restart frontend
```

`docker compose logs frontend` shows `using mounted cert` or `generated self-signed cert`.
`certs/` is git-ignored: never commit a private key.

Old clones may have empty **folders** named `certs/local/localhost.pem/` and
`certs/local/localhost-key.pem/` (created by an older compose file). They no longer block
the start (nginx falls back to self-signed); to use mkcert, delete them first:
`rm -r certs/local/localhost.pem certs/local/localhost-key.pem`.

## Postman and curl

- Base URL: `https://localhost:8443/api`. Endpoints: [docs/api.md](docs/api.md).
- With the self-signed certificate, turn off SSL certificate verification (Postman:
  Settings > General > SSL certificate verification; curl: `-k`).
- Log in once and reuse the token: `/api/auth/` is rate limited (see below).

```bash
curl -k -X POST https://localhost:8443/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"auditor@example.com","displayName":"Auditor","password":"Audit-2026!"}'

curl -k -X POST https://localhost:8443/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"auditor@example.com","password":"Audit-2026!"}'
# -> {"token":"..."}

curl -k https://localhost:8443/api/movies -H 'Authorization: Bearer <token>'
```

Passwords need at least 8 characters with an uppercase letter, a lowercase letter, a digit
and a symbol.

## Admin account

Everyone who registers gets the role `USER`. Creating, editing and deleting movies needs
`ADMIN`.

**From `.env` (recommended):** set `ADMIN_EMAIL` and `ADMIN_PASSWORD` before
`docker compose up`. user-service creates that account with role `ADMIN` at startup (or
promotes an existing account with that email). The repo ships no admin password: both are
empty in `.env.example`, which means no admin. The password must follow the password rules
(8+ characters, upper, lower, digit, symbol); a weak one stops user-service with a clear log
line. It is only used to create the account: changing it later in `.env` does not reset it.

**By hand, for an account you registered:**

1. Register in the app (or `POST /api/auth/register`).
2. In Neo4j Browser (http://127.0.0.1:7474), run (email in lower case):

   ```cypher
   :param email => 'auditor@example.com'
   ```

   ```cypher
   MATCH (u:User {email: $email}) SET u.role = 'ADMIN' RETURN u.email, u.role
   ```

3. Log out and log in again: the role is read into the token at login.

## Demo data

`neo4j-init` loads [`scripts/neo4j/03-demo-data.cypher`](scripts/neo4j/03-demo-data.cypher)
on every start (safe to run again): 10 genres, 50 movies, 20 demo users in 4 taste groups
and their ratings, so recommendations have something to work with.

Demo users have **no password**: nobody can log in as them. Register your own account in
the app (or `POST /api/auth/register`), then rate movies to get recommendations.

To look at the graph in Neo4j Browser, see the ready queries in
[docs/architecture.md](docs/architecture.md).

### Posters

Demo movies have a `posterUrl` from [TMDB](https://www.themoviedb.org/) (images loaded from
`https://image.tmdb.org`, allowed in the CSP `img-src`). Without internet, or for a movie
without `posterUrl`, the app draws a generated poster instead.

To refresh the poster links (needs `TMDB_API_TOKEN` in `.env`, see `.env.example`):

```bash
set -a; source ./.env; set +a
node scripts/tmdb/fetch-posters.mjs
```

It rewrites `posterUrl` in `scripts/neo4j/03-demo-data.cypher`; commit that file. Admins can
also set or change a poster URL (`https://` only) in the movie form.

## Settings to keep

- `FRONTEND_HTTPS_PORT` must stay `8443`: nginx redirects HTTP to the fixed port 8443.
- `FRONTEND_ORIGIN` (default `https://localhost:8443`) must match the address in the
  browser bar. Use `https://localhost:8443`, not `https://127.0.0.1:8443`, or the gateway
  refuses the API calls (CORS).
- Login rate limit: `/api/auth/` (login, register, 2FA) accepts 1 request per second per
  client IP, with a burst of 5. Past that, it answers `429 Too Many Requests`: wait a few
  seconds and try again.

## Stop

```bash
docker compose down       # stops and removes the containers, keeps the database
docker compose up -d --wait   # start again (no --build needed if the code did not change)
```

Start from an empty database (**deletes all data**, including registered accounts):

```bash
docker compose down -v
```

After a code change: `docker compose up -d --build --wait`.

## Troubleshooting

```bash
docker compose ps -a                # which container is not healthy
docker compose logs <service>       # e.g. docker compose logs user-service
```

- `NEO4J_PASSWORD is required` / `JWT_SECRET is required`: `.env` is missing or incomplete.
- Port 4200 or 8443 already in use (e.g. `ng serve`): change `FRONTEND_PORT` in `.env`
  (8443 must stay, see above).
- `neo4j` stays unhealthy on the first start: it downloads the GDS plugin, which needs
  internet. Check `docker compose logs neo4j`.
- Changed `NEO4J_PASSWORD` after the first start: Neo4j keeps the old one in its volume.
  Put the old one back, or reset with `docker compose down -v`.
- `429 Too Many Requests` on login: the rate limit above. Wait a few seconds.
- Browser certificate warning: expected with the self-signed fallback (see HTTPS certificate).

## Local development (without Docker for the services)

Run Neo4j in Docker and the services with Maven (`dev` profile):
see [docs/database/neo4j-setup-guide.md](docs/database/neo4j-setup-guide.md).
Frontend: `cd frontend && npm install && npm start` (http://localhost:4200, proxies `/api`
to the gateway on 8080).

## Docs

- [Architecture](docs/architecture.md): containers, request path, data ownership, graph queries
- [API contract](docs/api.md)
- [Security](docs/SECURITY.md)
- [Testing](docs/TESTING.md)
- [Recommendations: GDS Node Similarity](docs/recommendations/gds-node-similarity.md)
- [Architecture decisions](docs/adr/): [0001 JWT at the gateway](docs/adr/0001-jwt-at-gateway.md),
  [0002 local HTTPS certificates](docs/adr/0002-local-https-certificates.md)
- [Graph model](docs/database/neo4j-graph-model.md)
- [Neo4j setup and local development](docs/database/neo4j-setup-guide.md)
