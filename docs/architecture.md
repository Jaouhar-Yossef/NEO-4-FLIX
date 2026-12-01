# Neo4flix — Architecture

Angular frontend, a Spring Cloud gateway, four Spring Boot services and one Neo4j database,
all started by `docker-compose.yml`. How to run it: [README](../README.md).

## 1. Containers

```mermaid
flowchart LR
  browser["Browser / Postman"]
  subgraph docker["Docker network"]
    nginx["frontend (nginx)<br/>TLS, rate limit, Angular app"]
    gw["api-gateway<br/>JWT check, routing"]
    us["user-service"]
    ms["movie-service"]
    rs["rating-service"]
    rec["recommendation-service"]
    neo[("neo4j<br/>5.26 Community + GDS")]
    init["neo4j-init<br/>(one-shot)"]
  end
  browser -- "https :8443<br/>(http :4200 redirects)" --> nginx
  browser -. "Neo4j Browser<br/>127.0.0.1:7474 only" .-> neo
  nginx -- "/api/**" --> gw
  gw --> us & ms & rs & rec
  us & ms & rs & rec -- Bolt --> neo
  init -- "schema + demo data" --> neo
```

| Container | What it does |
|---|---|
| `frontend` | nginx: HTTPS (TLS 1.2/1.3), HTTP → HTTPS redirect, security headers and CSP, rate limit on `/api/auth/`, serves the Angular app, forwards `/api/` to the gateway |
| `api-gateway` | Spring Cloud Gateway (WebFlux): checks the JWT, sets the `X-User-*` headers, applies the `ADMIN` rule, routes to the services, removes `/api` |
| `user-service` | Register, login, 2FA (TOTP), profile, account deletion; also friends and shares (not used by the UI) |
| `movie-service` | Movies (read for any logged-in user, write for `ADMIN`), genres, search, watchlist |
| `rating-service` | Create, update, delete and list ratings |
| `recommendation-service` | Recommendations with GDS Node Similarity |
| `neo4j` | The one database for every service |
| `neo4j-init` | Runs `01-schema.cypher` and `03-demo-data.cypher`, then exits |

Only nginx publishes ports (`4200` → HTTP, `8443` → HTTPS). Neo4j is published on
`127.0.0.1` only (ports 7474 and 7687), so only the local machine can open the Neo4j Browser.
The gateway and the services have no published port: they are reachable only inside the
Docker network.

## 2. Request path

```text
browser → nginx → api-gateway → service → Neo4j
```

1. **nginx** terminates TLS. Requests to `/api/auth/` (login, register, 2FA) are limited to
   1 per second per client IP, burst 5; beyond that nginx answers `429` itself. Other paths
   under `/api/` go to the gateway unchanged; everything else is the Angular app
   (unknown paths fall back to `index.html`).
2. **api-gateway** ([ADR 0001](adr/0001-jwt-at-gateway.md)):
   - Public without a token: `POST /api/auth/register`, `/api/auth/login`,
     `/api/auth/2fa/verify`.
   - Every other request needs `Authorization: Bearer <token>` with a valid signature, not
     expired, and `type = access` (the 2FA temporary token is refused). Otherwise `401`.
   - It removes any `X-User-*` header sent by the client, then sets `X-User-Id`,
     `X-User-Email` and `X-User-Role` from the token.
   - `ADMIN` rule: any method other than `GET` / `HEAD` on `/api/movies/**` needs role
     `ADMIN` (`403`). Exception since #44: a `USER` may `POST` and `DELETE`
     `/api/movies/me/watchlist/{movieId}` (their own watchlist; exactly one path segment
     after `watchlist/`).
   - It removes `/api` and forwards to the service (`/api/auth/**` and `/api/users/**` →
     user-service, `/api/movies/**` → movie-service, `/api/ratings/**` → rating-service,
     `/api/recommendations/**` → recommendation-service).
   - Timeouts: 2 s to connect, 10 s for the response (`504`). Errors are ProblemDetail
     (`application/problem+json`).
3. **Services** read the user from the `X-User-*` headers; they do not check the JWT. This is
   safe only because nothing outside Docker can reach them (section 1).
4. **Neo4j**: services send parameterized Cypher over Bolt.

CORS: the gateway allows one origin, `FRONTEND_ORIGIN` (default `https://localhost:8443`).

## 3. Data ownership

All services share one Neo4j database. Each kind of data has one service that writes it;
the others only read it.

```mermaid
flowchart LR
  user(["User"])
  share(["Share"])
  movie(["Movie"])
  genre(["Genre"])
  user -- "RATED<br/>rating, createdAt, updatedAt" --> movie
  user -- WATCHLIST --> movie
  movie -- HAS_GENRE --> genre
  user -- FRIEND --> user
  user -- SENT --> share
  share -- RECEIVED_BY --> user
  share -- SHARES_MOVIE --> movie
  classDef userSvc fill:#dbeafe,stroke:#1d4ed8,color:#111
  classDef movieSvc fill:#dcfce7,stroke:#15803d,color:#111
  class user,share userSvc
  class movie,genre movieSvc
  linkStyle 0 stroke:#c2410c,stroke-width:3px
```

Blue nodes: written by user-service (with `FRIEND`, `SENT`, `RECEIVED_BY`, `SHARES_MOVIE`).
Green nodes: written by movie-service (with `HAS_GENRE`, `WATCHLIST`). Orange `RATED`:
written by rating-service.

| Data in the graph | Written by | How |
|---|---|---|
| `User` | user-service | Spring Data Neo4j repository (`UserRepository`) |
| `(:User)-[:FRIEND]->(:User)` | user-service | `@Query` Cypher in `UserRepository` |
| `Share`, `SENT`, `RECEIVED_BY`, `SHARES_MOVIE` | user-service | `Neo4jClient` Cypher (`ShareRepositoryCustomImpl`) |
| `Movie`, `(:Movie)-[:HAS_GENRE]->(:Genre)` | movie-service | Spring Data Neo4j repository (`MovieRepository`) |
| `Genre` | movie-service (a new genre name on a movie creates it) | Spring Data Neo4j repository (`GenreRepository`) |
| `(:User)-[:WATCHLIST]->(:Movie)` | movie-service | `@Query` Cypher in `MovieRepository` |
| `(:User)-[:RATED {rating, createdAt, updatedAt}]->(:Movie)` | rating-service | `Neo4jClient` Cypher (`RatingRepository`) |
| (nothing) | recommendation-service | reads only; its GDS projection is in memory and dropped after each request |
| Schema and demo data | `neo4j-init` | `scripts/neo4j/01-schema.cypher`, `03-demo-data.cypher` |

Deletes use `DETACH DELETE`: deleting an account (user-service) also removes that user's
relationships, and deleting a movie (movie-service) also removes the relationships to it.

**Why one shared database:**

- Neo4j Community Edition has one user database; several databases need Enterprise Edition.
- The graph is the point of the project: `RATED` connects users (user-service) to movies
  (movie-service), and recommendations need users, movies and ratings in one graph. Split
  databases would need copies of the same nodes kept in sync.
- The cost: services are coupled by property names. The writer's Cypher is the reference;
  the graph model doc is [docs/database/neo4j-graph-model.md](database/neo4j-graph-model.md).

## 4. Authentication

1. **Register** `POST /api/auth/register`: password policy (8+ characters, upper case,
   lower case, digit, symbol; max 72 bytes), password stored as a BCrypt hash, role `USER`.
2. **Login** `POST /api/auth/login`:
   - without 2FA: returns an access token;
   - with 2FA: returns a temporary token (`type = 2fa`, 5 minutes) instead.
3. **2FA verify** `POST /api/auth/2fa/verify` with the temporary token and the 6-digit TOTP
   code: returns an access token.
4. **Access token**: JWT, HS256 signed with `JWT_SECRET`; claims `sub` (user id), `email`,
   `role`, `type = access`; lifetime `JWT_EXPIRATION_MS` (default 1 hour). user-service signs
   it, the gateway checks it; no other service has the secret.
5. **2FA setup** (logged in): `POST /api/auth/2fa/setup` returns an `otpauth://` URI for an
   authenticator app; `POST /api/auth/2fa/enable` with a valid code turns it on.
6. The Angular app keeps the token in `sessionStorage` and sends it in the `Authorization`
   header (no cookies).

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as nginx
  participant G as api-gateway
  participant U as user-service
  participant S as movie-service (any service)
  B->>N: POST /api/auth/login {email, password}
  Note over N: TLS, /api/auth/ limited to 1 r/s per IP (burst 5), else 429
  N->>G: POST /api/auth/login
  Note over G: public path: no token needed
  G->>U: POST /auth/login
  alt 2FA off
    U-->>B: {token}
  else 2FA on
    U-->>B: {twoFactorRequired, tempToken} (5 min)
    B->>N: POST /api/auth/2fa/verify {tempToken, code}
    N->>G: POST /api/auth/2fa/verify
    G->>U: POST /auth/2fa/verify
    U-->>B: {token}
  end
  B->>N: GET /api/movies, Authorization: Bearer token
  N->>G: GET /api/movies
  Note over G: check signature, expiry, type = access (else 401)<br/>remove client X-User-*, ADMIN rule (else 403)
  G->>S: GET /movies + X-User-Id, X-User-Email, X-User-Role
  S-->>B: 200 JSON
```

Why the JWT is checked only at the gateway: [ADR 0001](adr/0001-jwt-at-gateway.md).
Security details: [SECURITY.md](SECURITY.md).

## 5. Spring Data Neo4j, not Neo4j-OGM

Every service uses **Spring Data Neo4j** (`spring-boot-starter-data-neo4j`, managed by
Spring Boot 4.1). Since version 6, Spring Data Neo4j has its own object mapping on top of the
Neo4j Java driver; it no longer uses Neo4j-OGM, and no service depends on OGM.

- **Mapped entities** (`@Node`, `@Relationship`, `Neo4jRepository`), for the data a service
  owns and reads as objects: `User` and `Share` (user-service), `Movie` with its `HAS_GENRE`
  relationship and `Genre` (movie-service).
- **`@Query` Cypher on a repository** when one statement is clearer than mapping: search
  with filters, `WATCHLIST`, `FRIEND`, deletes.
- **`Neo4jClient`** (plain Cypher with parameters, rows mapped by hand):
  - rating-service: `RATED` connects a `User` and a `Movie` that other services own. It has
    no entity classes for them, so saving an entity cannot overwrite their properties; it
    only matches them by id and `MERGE`s the relationship.
  - recommendation-service: it calls GDS procedures (`gds.graph.project`,
    `gds.nodeSimilarity.stream`, `gds.graph.drop`) and returns computed rows (scores,
    counts), not stored entities. There is nothing to map.

## 6. Recommendations

The brief lists a separate Recommendation microservice, so recommendations live in
`recommendation-service`, not in movie-service (the audit sheet asks the movie service; this
is where the answer is). movie-service only serves movie data.

It uses Neo4j Graph Data Science **Node Similarity** on the `(:User)-[:RATED]->(:Movie)`
graph: users who rated the same movies are similar, and movies that similar users rated
highly, and that you have not rated, are recommended. When there are no personal results
(no ratings yet, or no similar users), it returns popular movies the user has not rated yet.
Details, Cypher and tuning:
[docs/recommendations/gds-node-similarity.md](recommendations/gds-node-similarity.md).

```mermaid
flowchart TD
  req["GET /api/recommendations<br/>(optional genre, year, page)"] --> rated{"Has the user<br/>rated movies?"}
  rated -- no --> popular["Popular movies the user has not rated<br/>personalized: false"]
  rated -- yes --> project["gds.graph.project<br/>User and Movie nodes, RATED relationships"]
  project --> sim["gds.nodeSimilarity.stream<br/>keep the pairs with this user"]
  sim --> adjust["Adjust each similarity by how differently<br/>the two users rated shared movies"]
  adjust --> cand["Movies those users rated 4 or 5<br/>that this user has not rated<br/>(genre and year filters)"]
  cand --> score["relevanceScore = sum of<br/>adjusted similarity x rating<br/>order and page"]
  score --> any{"Any results?"}
  any -- yes --> personal["Personalized list<br/>personalized: true"]
  any -- no --> popular
  score -.->|"always, in finally"| drop["gds.graph.drop"]
```

## 7. Show the graph in Neo4j Browser

Open http://127.0.0.1:7474 and log in with `NEO4J_USERNAME` / `NEO4J_PASSWORD` from `.env`.
Each query below is one statement: paste it and run it. Results with nodes or paths show as
a graph; click a node or relationship to see its properties.

On a fresh start the database holds the demo data: `User`, `Movie`, `Genre`, `RATED` and
`HAS_GENRE`. `WATCHLIST`, `FRIEND` and `Share` rows appear only after someone creates them
(watchlist in the app; friends and shares only through the API, see [api.md](api.md)).

**Overview**

```cypher
CALL db.schema.visualization()
```

```cypher
MATCH (n) RETURN labels(n)[0] AS label, count(*) AS nodes ORDER BY label
```

```cypher
MATCH ()-[r]->() RETURN type(r) AS type, count(*) AS relationships ORDER BY type
```

**One query per node label**

```cypher
MATCH (u:User) RETURN u LIMIT 25
```

```cypher
MATCH (m:Movie) RETURN m LIMIT 25
```

```cypher
MATCH (g:Genre) RETURN g
```

```cypher
MATCH (s:Share) RETURN s LIMIT 25
```

**One query per relationship type**

```cypher
MATCH p = (:User)-[:RATED]->(:Movie) RETURN p LIMIT 50
```

The rating attributes as a table:

```cypher
MATCH (u:User)-[r:RATED]->(m:Movie)
RETURN u.displayName AS user, m.title AS movie, r.rating AS rating,
       r.createdAt AS createdAt, r.updatedAt AS updatedAt
ORDER BY r.createdAt DESC LIMIT 10
```

```cypher
MATCH p = (:Movie)-[:HAS_GENRE]->(:Genre) RETURN p LIMIT 50
```

```cypher
MATCH p = (:User)-[:WATCHLIST]->(:Movie) RETURN p LIMIT 50
```

```cypher
MATCH p = (:User)-[:FRIEND]->(:User) RETURN p LIMIT 50
```

```cypher
MATCH p = (:User)-[:SENT]->(s:Share)-[:RECEIVED_BY]->(:User), q = (s)-[:SHARES_MOVIE]->(:Movie)
RETURN p, q LIMIT 25
```

**One demo user**: Nova (`demo-user-01`), with the movies they rated, the genres of those
movies, and their watchlist:

```cypher
MATCH (u:User {id: 'demo-user-01'})
OPTIONAL MATCH rated = (u)-[:RATED]->(:Movie)-[:HAS_GENRE]->(:Genre)
OPTIONAL MATCH saved = (u)-[:WATCHLIST]->(:Movie)
RETURN u, collect(DISTINCT rated) AS rated, collect(DISTINCT saved) AS watchlist
```

Demo users cannot log in, so their watchlist is empty. To see a watchlist, register, add
movies to your watchlist in the app, and replace `{id: 'demo-user-01'}` with
`{email: 'you@example.com'}`.
