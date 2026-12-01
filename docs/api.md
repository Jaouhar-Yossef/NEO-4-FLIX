# Neo4flix — Backend API Contract

This document describes the backend endpoints currently implemented in the
Neo4flix services.

## 1. Overview

The frontend communicates with the backend through the API Gateway.

**Base URL (local Docker setup):**

```text
https://localhost:8443/api
```

With the self-signed fallback certificate, turn off SSL certificate verification in
Postman (or use `curl -k`). See the README.

The API Gateway routes requests as follows:

| Gateway prefix | Backend service | Forwarded prefix |
|---|---|---|
| `/api/auth/**` | user-service | `/auth/**` |
| `/api/users/**` | user-service | `/users/**` |
| `/api/movies/**` | movie-service | `/movies/**` |
| `/api/ratings/**` | rating-service | `/ratings/**` |
| `/api/recommendations/**` | recommendation-service | `/recommendations/**` |

The gateway removes the `/api` prefix before forwarding requests.

## 2. Authentication and authorization

Protected endpoints require:

```http
Authorization: Bearer <access-token>
```

The JWT is signed using `JWT_SECRET`.

The gateway validates the token signature, expiration and token type.
Only tokens with `type=access` are accepted for protected API requests.

### Public endpoints

These POST endpoints do not require a JWT:

- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/2fa/verify`

All other API endpoints require a valid access token.

### Roles

Movie write operations require the `ADMIN` role:

- `POST /api/movies`
- `PUT /api/movies/{id}`
- `DELETE /api/movies/{id}`

Movie `GET` and `HEAD` requests require authentication but do not require
the `ADMIN` role.

### Trusted user headers

After validating the JWT, the gateway forwards:

- `X-User-Id`
- `X-User-Email`
- `X-User-Role`

Client-supplied headers beginning with `X-User-` are removed before
forwarding. Backend services use the trusted headers supplied by the gateway.

### CORS

The gateway allows the configured frontend origin (`FRONTEND_ORIGIN`). The default is:

```text
https://localhost:8443
```

Allowed methods: GET, POST, PUT, PATCH, DELETE.

## 3. Authentication API

Base path: `/api/auth`

### POST `/api/auth/register`

Registers a new user. No JWT required.

Request:

```json
{
  "email": "alice@example.com",
  "displayName": "Alice",
  "password": "S3cure!pass"
}
```

Validation:
- `email` is required and must be a valid email address (maximum 254 characters).
- `displayName` is required (maximum 50 characters).
- `password` is required. The authentication service also applies its password policy.

Response: `201 Created`

```json
{
  "id": "user-id",
  "email": "alice@example.com",
  "displayName": "Alice"
}
```

### POST `/api/auth/login`

Authenticates a user. No JWT required.

Request:

```json
{
  "email": "alice@example.com",
  "password": "S3cure!pass"
}
```

Response when two-factor authentication is disabled:

```json
{
  "token": "access-jwt"
}
```

Response when two-factor authentication is enabled:

```json
{
  "twoFactorRequired": true,
  "tempToken": "temporary-jwt"
}
```

The temporary token is only for the second authentication step. It is not
accepted as an access token by the API Gateway.

### POST `/api/auth/2fa/verify`

Completes login when two-factor authentication is required. No access JWT required.

Request:

```json
{
  "tempToken": "temporary-jwt",
  "code": "123456"
}
```

The code must contain exactly six digits.

Response:

```json
{
  "token": "access-jwt"
}
```

### POST `/api/auth/2fa/setup`

Requires an access JWT.

Starts two-factor authentication setup for the authenticated user.

Response:

```json
{
  "otpauthUri": "otpauth://totp/..."
}
```

### POST `/api/auth/2fa/enable`

Requires an access JWT.

Request:

```json
{
  "code": "123456"
}
```

The code must contain exactly six digits.

Response: `204 No Content`.

## 4. User API

Base path: `/api/users`

All endpoints require an access JWT. The user is identified using the JWT
subject (`sub`), not a user ID supplied by the client.

### GET `/api/users/me`

Returns the authenticated user's profile.

Example response:

```json
{
  "id": "user-id",
  "email": "alice@example.com",
  "displayName": "Alice",
  "twoFactorEnabled": false
}
```

### PUT `/api/users/me`

Updates the authenticated user's display name.

Request:

```json
{
  "displayName": "Alice B."
}
```

`displayName` is required and must not exceed 50 characters.

Returns the updated profile.

### GET `/api/users/me/ratings`

Returns the authenticated user's rating history.

Example response:

```json
[
  {
    "movie": {
      "id": "movie-id",
      "title": "The Matrix",
      "releaseYear": 1999,
      "genres": ["Science Fiction"],
      "averageRating": 4.5,
      "ratingCount": 2,
      "posterUrl": "https://image.tmdb.org/t/p/w342/matrix.jpg"
    },
    "score": 4,
    "updatedAt": "2026-11-26T10:00:00Z"
  }
]
```

### DELETE `/api/users/me`

Deletes the authenticated user's account.

Response: `204 No Content`.

## 5. Movie API

Base path: `/api/movies`

All endpoints require an access JWT. Write operations additionally require
the `ADMIN` role.

### GET `/api/movies`

Searches and retrieves movies. All query parameters are optional.

| Parameter | Description |
|---|---|
| `title` | Movie title filter |
| `genre` | Genre filter |
| `year` | Release year |
| `page` | Page index, default `0` |
| `size` | Page size, default `20`, maximum `100` |
| `sortBy` | Sort field, default `title` |
| `direction` | Sort direction, default `ASC` |

Example:

```http
GET /api/movies?genre=Drama&page=0&size=20
```

`GET /api/movies/search` supports the same search parameters.

Returns a paginated movie response.


### GET `/api/movies/genres`

Returns all distinct movie genre names, sorted alphabetically.

Requires an access JWT. Any authenticated user can access this endpoint.

Example response:

```json
[
  "Action",
  "Comedy",
  "Drama",
  "Sci-Fi"
]
```

Returns an empty array (`[]`) when no genres exist.


### GET `/api/movies/{id}`

Returns movie details for the requested movie ID.

The optional `X-User-Id` header is supplied by the gateway when a user is
authenticated.

Returns movie details, including user-specific information where available.

### POST `/api/movies`

Creates a movie. Requires the `ADMIN` role.

Request:

```json
{
  "title": "The Matrix",
  "releaseYear": 1999,
  "genres": ["Science Fiction", "Action"],
  "posterUrl": "https://image.tmdb.org/t/p/w342/matrix.jpg"
}
```

Validation:
- `title` is required and cannot exceed 200 characters.
- `releaseYear` is required and must be between 1888 and 2100.
- `genres` must not be empty and must not contain blank values.
- `posterUrl` is optional, at most 500 characters, and must start with `https://`. Blank or
  missing means no poster (stored as `null`). `http://`, `javascript:` and `data:` URLs get `400`.

Genre names are trimmed; a name that does not exist yet creates a new `Genre`.

Returns `200 OK` with the created movie (`genres` as `{ id, name }` objects).

### PUT `/api/movies/{id}`

Updates a movie. Requires the `ADMIN` role.

Uses the same request body and validation rules as movie creation.
Returns `200 OK` with the updated movie; `404` ProblemDetail for an unknown id.

### DELETE `/api/movies/{id}`

Deletes a movie. Requires the `ADMIN` role.
Returns `200 OK` with an empty body; `404` ProblemDetail for an unknown id.
Its ratings and watchlist relationships are deleted with it.

## 6. Rating API

Base path: `/api/ratings`

Rating operations use the authenticated user's ID supplied by the gateway.

A rating must be an integer between 1 and 5.

### POST `/api/ratings`

Creates a rating for a movie.

Request:

```json
{
  "movieId": "movie-id",
  "rating": 4
}
```

Response: `201 Created`.

Returns a rating object containing the movie ID, user ID, rating and
creation/update timestamps.

### GET `/api/ratings/me`

Returns the authenticated user's ratings.

### GET `/api/ratings/movie/{movieId}`

Returns ratings associated with the specified movie.

### PUT `/api/ratings/{movieId}`

Updates the authenticated user's rating for the specified movie.

Request:

```json
{
  "rating": 5
}
```

The rating must be between 1 and 5.

### DELETE `/api/ratings/{movieId}`

Deletes the authenticated user's rating for the specified movie.

Response: `204 No Content`.

## 7. Recommendation API

Base path: `/api/recommendations`

All endpoints require an access JWT.

### GET `/api/recommendations`

Returns movie recommendations for the authenticated user.

Optional query parameters:

| Parameter | Description |
|---|---|
| `genre` | Filter recommendations by genre |
| `year` | Filter by release year |
| `page` | Page index, default `0` |
| `size` | Page size, default `20`, maximum `100` |

Example:

```http
GET /api/recommendations?genre=Drama&page=0&size=10
```

Response structure:

```json
{
  "content": [
    {
      "id": "movie-id",
      "title": "Example Movie",
      "releaseYear": 2020,
      "genres": ["Drama"],
      "averageRating": 4.5,
      "ratingCount": 12,
      "relevanceScore": 8.42,
      "similarUsersCount": 5,
      "posterUrl": "https://image.tmdb.org/t/p/w342/example.jpg"
    }
  ],
  "page": 0,
  "size": 10,
  "totalElements": 1,
  "totalPages": 1,
  "personalized": true
}
```

> `relevanceScore` is an illustrative cumulative score and is not limited to the 1–5 rating scale.

Recommendation behavior:

- **Personalized recommendations:** When the user has rating history and suitable similar users and candidate movies are found, recommendations are ranked using a cumulative similarity-weighted rating score:

  `relevanceScore = Σ(adjustedSimilarity × candidateRating)`

  Each supporting user's contribution is based on their adjusted similarity to the current user and their rating of the candidate movie. Movies supported by more similar users can accumulate higher scores.

- `averageRating` is the average rating from all users who rated the movie. It is provided as a display metric and is separate from `relevanceScore`.

- `similarUsersCount` indicates the number of distinct users supporting the recommendation.

- **Popular fallback:** If the user has no rating history, or personalized recommendations produce no candidates, the service returns popular recommendations and sets `personalized` to `false`.

- Popular fallback recommendations exclude movies already rated by the authenticated user.

- Genre, year, and pagination filters are applied to both personalized and popular recommendations.

## 8. Friends API

Base path: `/api/users/me/friends`

All endpoints require an access JWT. The authenticated user's identity is obtained from the JWT by the API Gateway.

### GET `/api/users/me/friends`

Returns the authenticated user's friends.

Response: `200 OK`.

```json
[
  {
    "id": "friend-user-id",
    "email": "friend@example.com",
    "displayName": "Friend Name"
  }
]
```

Friendships use an undirected `FRIEND` relationship. Each friendship is listed for both users.

### POST `/api/users/me/friends`

Adds a friend using their email address. Email matching is normalized, and an existing friendship is not duplicated.

Request:

```json
{
  "email": "friend@example.com"
}
```

Response: `204 No Content`.

Errors:
- `400 Bad Request`: Invalid or missing email, or attempting to add yourself.
- `404 Not Found`: No user exists with the supplied email.

### DELETE `/api/users/me/friends/{friendId}`

Removes the friendship with the specified user.

Response: `204 No Content`.

Errors:
- `400 Bad Request`: Invalid friend ID or attempting to remove yourself.
- `404 Not Found`: User does not exist.

## 9. Watchlist API

Base path: `/api/movies/me/watchlist`

All endpoints require an access JWT.

### GET `/api/movies/me/watchlist`

Returns the authenticated user's watchlist.

Response: `200 OK`.

The response is an array of movie summaries:

```json
[
  {
    "id": "movie-050",
    "title": "A Quiet Place",
    "releaseYear": 2018,
    "genres": ["Horror", "Thriller"],
    "averageRating": 4.2,
    "ratingCount": 10,
    "posterUrl": null
  }
]
```

### POST `/api/movies/me/watchlist/{movieId}`

Adds a movie to the authenticated user's watchlist.

Adding a movie that is already in the watchlist is idempotent and does not create a duplicate relationship.

Response: `204 No Content`.

Errors:
- `400 Bad Request`: Invalid movie or user ID.
- `404 Not Found`: Movie or user does not exist.

### DELETE `/api/movies/me/watchlist/{movieId}`

Removes a movie from the authenticated user's watchlist.

Response: `204 No Content`.

Removing a movie that is not in the watchlist does not create an error.

## 10. Sharing API

Base path: `/api/users/me/shares`

All endpoints require an access JWT.

### POST `/api/users/me/shares`

Shares a movie with another user. The recipient must be a friend of the authenticated user.

Request:

```json
{
  "recipientId": "recipient-user-id",
  "movieId": "movie-050",
  "message": "You should watch this movie!"
}
```

The `message` field is optional and must contain at most 280 characters.

Response: `201 Created`.

```json
{
  "id": "share-id",
  "message": "You should watch this movie!",
  "createdAt": "2026-11-28T18:30:00Z",
  "readAt": null,
  "senderId": "sender-user-id",
  "senderEmail": "sender@example.com",
  "senderDisplayName": "Sender",
  "recipientId": "recipient-user-id",
  "recipientEmail": "recipient@example.com",
  "recipientDisplayName": "Recipient",
  "movieId": "movie-050",
  "movieTitle": "A Quiet Place",
  "movieReleaseYear": 2018
}
```

Errors:
- `400 Bad Request`: Missing or invalid IDs, sharing with yourself, or a message longer than 280 characters.
- `403 Forbidden`: Recipient is not a friend of the sender.
- `404 Not Found`: Sender, recipient, or movie does not exist.
- `409 Conflict`: Share could not be created because of a resource conflict.

### GET `/api/users/me/shares/received`

Returns shares received by the authenticated user.

Response: `200 OK`, containing an array of share objects using the response structure shown above.

### GET `/api/users/me/shares/sent`

Returns shares sent by the authenticated user.

Response: `200 OK`, containing an array of share objects using the response structure shown above.

### PATCH `/api/users/me/shares/{shareId}/read`

Marks a received share as read. Only the recipient can mark the share as read.

Response: `204 No Content`.

Errors:
- `404 Not Found`: Share does not exist or does not belong to the authenticated recipient.



## 11. Error responses

The API uses HTTP status codes to indicate request outcomes.

| Status | Meaning |
|---|---|
| `400 Bad Request` | Invalid request data or query parameters |
| `401 Unauthorized` | Missing, invalid, expired or unsupported token |
| `403 Forbidden` | Authenticated user does not have permission |
| `404 Not Found` | Requested resource does not exist |
| `409 Conflict` | Resource conflict, such as an existing email |
| `500 Internal Server Error` | Unexpected server error |
| `503 Service Unavailable` | A downstream service is unavailable |

Gateway authentication errors use `application/problem+json`.

Example:

```json
{
  "status": 401,
  "title": "Unauthorized",
  "detail": "missing or invalid token"
}
```

## 12. Data conventions

- Request and response bodies use JSON.
- JSON properties use `camelCase`.
- Date/time values use ISO-8601 representations.
- Protected requests use the `Authorization: Bearer <token>` header.
- The API Gateway is the intended entry point for frontend API requests.
- Every movie object (search, details, watchlist, recommendations, rating history) has
  `posterUrl`: an `https://` image URL, or `null` when the movie has no poster. The frontend
  then draws a generated poster.
