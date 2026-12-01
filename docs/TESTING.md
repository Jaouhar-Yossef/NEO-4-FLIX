# Neo4flix — Automated Testing

This document describes the automated test suites (backend and frontend) and how to run them.

## 1. Testing stack

The backend tests use:

- JUnit 5 for test execution.
- Mockito for unit tests and dependency mocking.
- Spring Boot Test for application and integration testing.
- Spring MVC test support for controller tests.
- Neo4j integration tests for repository queries and graph behavior.

The frontend tests use Vitest through the Angular CLI (`ng test`).

## 2. Test coverage by service

Counts from one run on 2026-12-01 (main `e9424c4`), 0 failures, 0 errors, 0 skipped.

| Service | Test classes | Tests passed |
|---|---|---:|
| Movie Service | MovieServiceTest, MovieControllerTest, MovieRepositoryIntegrationTest | 60 |
| Rating Service | RatingServiceTest, RatingControllerTest, RatingRepositoryIntegrationTest | 36 |
| Recommendation Service | RecommendationServiceTest, RecommendationControllerTest, RecommendationRepositoryIntegrationTest | 29 |
| User Service | AuthControllerTest, PasswordPolicyTest, TotpServiceTest, JwtServiceTest, UserControllerTest, UserServiceTest | 77 |
| API Gateway | ApiGatewayApplicationTests, CorsTest, GatewayErrorHandlerTest, GatewayRoutesTest, GatewayTimeoutTest, JwtAuthFilterTest | 34 |
| Frontend | `*.spec.ts` files under `frontend/src` (Vitest, 20 files) | 164 |

The test suites cover:

### User Service
- Registration and authentication behavior.
- Password policy validation.
- Two-factor authentication and TOTP behavior.
- JWT service behavior.
- User profile operations.
- User service business logic.

### Movie Service
- Movie service business logic.
- Movie controller request handling.
- Movie repository queries against Neo4j.
- Movie search and persistence behavior.

### Rating Service
- Rating creation and update behavior.
- Rating validation.
- Rating controller endpoints.
- Rating repository queries against Neo4j.

### Recommendation Service
- Recommendation business logic.
- Recommendation controller behavior.
- Recommendation repository queries against Neo4j.
- Recommendation pagination and fallback behavior.

### API Gateway
- Gateway route configuration.
- JWT authentication filter behavior.
- CORS configuration.
- Gateway error handling.
- Connection and response timeout behavior.

## 3. Prerequisites

- Java 21 and Maven (backend).
- Node 24 (frontend).
- A running Neo4j instance for repository integration tests.
- Project environment variables configured in `.env`.

The repository integration tests use a real Neo4j database. Make sure Neo4j
is running and that the connection settings are available to the test process.

For a local Docker Compose setup:

```bash
docker compose up -d neo4j
```

Load environment variables before running tests when required:

```bash
set -a
source ./.env
set +a
```

Do not use `docker compose down -v` as part of test setup: it deletes
persistent database data.

## 4. Run all tests

Run each backend service test suite from the repository root:

```bash
mvn -f backend/user-service/pom.xml test
mvn -f backend/movie-service/pom.xml test
mvn -f backend/rating-service/pom.xml test
mvn -f backend/recommendation-service/pom.xml test
mvn -f backend/api-gateway/pom.xml test
```

Frontend (no Neo4j needed):

```bash
cd frontend
npm ci
npm test
```

Expected: 0 failures and 0 errors in every suite (counts in section 2).

## 5. Run an individual test class

Use Maven Surefire's `-Dtest` option.

Examples:

```bash
mvn -f backend/movie-service/pom.xml \
  -Dtest=MovieServiceTest test

mvn -f backend/rating-service/pom.xml \
  -Dtest=RatingControllerTest test

mvn -f backend/recommendation-service/pom.xml \
  -Dtest=RecommendationServiceTest test

mvn -f backend/user-service/pom.xml \
  -Dtest=AuthControllerTest test

mvn -f backend/api-gateway/pom.xml \
  -Dtest=JwtAuthFilterTest test
```

## 6. Run Neo4j repository integration tests

These tests verify repository behavior against Neo4j.

```bash
mvn -f backend/movie-service/pom.xml \
  -Dtest=MovieRepositoryIntegrationTest test

mvn -f backend/rating-service/pom.xml \
  -Dtest=RatingRepositoryIntegrationTest test

mvn -f backend/recommendation-service/pom.xml \
  -Dtest=RecommendationRepositoryIntegrationTest test
```

Ensure the Neo4j connection URI, username and password match the running
database before executing these tests.

## 7. Test reports

Maven Surefire generates XML and text reports under each service's:

```text
target/surefire-reports/
```

For example:

```text
backend/movie-service/target/surefire-reports/
backend/rating-service/target/surefire-reports/
backend/recommendation-service/target/surefire-reports/
backend/user-service/target/surefire-reports/
backend/api-gateway/target/surefire-reports/
```

These reports contain test counts, failures, errors and execution details.

## 8. API documentation

The current backend API contract is documented in:

- [API Contract](api.md)

The API contract documents gateway routes, authentication, authorization,
request parameters, request bodies and response structures.

## 9. Stress test

Script: [`tests/stress/stress.js`](../tests/stress/stress.js) (k6). Each virtual user logs in
once in `setup()` (the `/api/auth/` rate limit is 1 r/s per IP, burst 5), then loops:
search → movie details → rate (PUT, or POST the first time) → recommendations, with a 1 s pause.
Load: ramp to 20 virtual users in 30 s, hold 60 s, ramp down 15 s.

Run it with the full stack up (`docker compose up -d --build --wait`), from the repository root
(Git Bash). k6 runs in a container, so nothing needs to be installed:

```bash
MSYS_NO_PATHCONV=1 docker run --rm -i -e BASE_URL=https://host.docker.internal:8443/api \
  grafana/k6:1.0.0 run - < tests/stress/stress.js
```

In a second terminal, during the run:

```bash
docker stats neo4flix-neo4j
```

### Results (2026-12-01)

Fresh clone of main `e9424c4`, self-signed certificate, demo data (50 movies).
Machine: Windows 11, Intel Core i7-13650HX, 24 GB RAM; Docker Desktop with 4 CPUs and 5.8 GB.

| Endpoint | p95 | avg | max |
|---|---:|---:|---:|
| `GET /api/movies?title=…` (search) | 71 ms | 27 ms | 247 ms |
| `GET /api/movies/{id}` (details) | 51 ms | 21 ms | 229 ms |
| `PUT`/`POST /api/ratings` (rate) | 85 ms | 34 ms | 339 ms |
| `GET /api/recommendations` (GDS) | 223 ms | 91 ms | 453 ms |

- 6,388 requests (41 req/s), 1,398 iterations, **0 % errors**, all k6 checks and thresholds passed.
- `docker stats` during the run: Neo4j CPU avg 87 %, peak 230 % (of 400 %), memory peak 1.4 GiB;
  recommendation-service peak 67 % CPU, 300 MiB; api-gateway peak 68 % CPU, 255 MiB.

## 10. Testing by hand

Bad-input checks through the gateway, as shown to the auditor. Every answer must be a 4xx (or 429)
`application/problem+json` body, without a stack trace or Cypher. Run from Git Bash with the stack up.

```bash
B=https://localhost:8443/api
J='Content-Type: application/json'
r() { echo "### $1"; shift; curl -sk -w '\n-> %{http_code} %{content_type}\n' "$@"; }

# Log in as a normal USER (register first if needed).
curl -sk -H "$J" -d '{"email":"demo@example.com","displayName":"Demo","password":"Dem0!test-pass"}' $B/auth/register
T=$(curl -sk -H "$J" -d '{"email":"demo@example.com","password":"Dem0!test-pass"}' $B/auth/login | sed -E 's/.*"token":"([^"]+)".*/\1/')
A="Authorization: Bearer $T"

r 'year=abc (400)'               -H "$A" "$B/movies?year=abc"
r 'page=999999999 (400)'         -H "$A" "$B/movies?page=999999999"
r 'rating 6 (400)'               -H "$A" -H "$J" -d '{"movieId":"movie-002","rating":6}' $B/ratings
r 'rating "x" (400)'             -H "$A" -H "$J" -d '{"movieId":"movie-002","rating":"x"}' $B/ratings
r 'malformed JSON (400)'         -H "$A" -H "$J" -d '{"movieId":"movie-002","rating":' $B/ratings
r 'text/plain (415)'             -H "$A" -H 'Content-Type: text/plain' -d 'hello' $B/ratings
r 'PATCH /ratings/x (405)'       -X PATCH -H "$A" -H "$J" -d '{"rating":3}' $B/ratings/x
r 'POST /recommendations (405)'  -X POST -H "$A" $B/recommendations
r 'no token (401)'               "$B/movies"
r 'USER on POST /movies (403)'   -H "$A" -H "$J" -d '{"title":"Hack","releaseYear":2000,"genres":["Drama"]}' $B/movies
```

2FA temporary token used as an access token (expect 401). Turn on 2FA for a user in the app
(profile page, authenticator app), then:

```bash
TEMP=$(curl -sk -H "$J" -d '{"email":"<2fa-user>","password":"<password>"}' $B/auth/login | sed -E 's/.*"tempToken":"([^"]+)".*/\1/')
r 'temp token as access token (401)' -H "Authorization: Bearer $TEMP" "$B/movies"
```

Brute force on login (expect a few 401, then 429):

```bash
for i in $(seq 1 20); do
  curl -sk -o /dev/null -w '%{http_code} ' -H "$J" -d '{"email":"demo@example.com","password":"wrong"}' $B/auth/login
done; echo
```

Results on 2026-12-01 (main `e9424c4`):

| Check | Status | `detail` |
|---|---:|---|
| `year=abc` | 400 | Failed to convert 'year' with value: 'abc' |
| `page=999999999` | 400 | Invalid request |
| rating 6 | 400 | Validation Failed: rating must be at most 5 |
| rating "x" | 400 | Failed to read request |
| malformed JSON | 400 | Failed to read request |
| `text/plain` | 415 | Content-Type 'text/plain;charset=UTF-8' is not supported. |
| `PATCH /api/ratings/x` | 405 | Method 'PATCH' is not supported. |
| `POST /api/recommendations` | 405 | Method 'POST' is not supported. |
| no token | 401 | missing or invalid token |
| 2FA temp token as access token | 401 | missing or invalid token |
| USER token on `POST /api/movies` | 403 | admin role required |
| 20 quick wrong logins | 401 ×6, then 429 | Too many attempts. Wait a moment and try again. |
