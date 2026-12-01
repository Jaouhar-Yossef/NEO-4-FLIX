# Neo4flix - Neo4j Graph Model

This document describes the graph model used by the Neo4flix backend.
It is based on the current Java models and Cypher queries.

## 1. Nodes

### User
Represents a registered user.

- `id`: unique identifier
- `email`: unique email address
- `displayName`: user's display name
- `passwordHash`: hashed password
- `role`: user role
- `twoFactorEnabled`: whether two-factor authentication is enabled
- `totpSecret`: secret used for TOTP authentication

### Movie
Represents a movie.

- `id`: unique identifier
- `title`: movie title
- `releaseYear`: release year
- `posterUrl`: poster image URL (`https://`), optional; written by movie-service, read by
  recommendation-service and user-service

### Genre
Represents a movie category.

- `id`: unique identifier
- `name`: genre name

### Share
Represents a movie shared by one user with another.

- `id`: unique identifier
- `message`: optional sharing message
- `createdAt`: date and time when the share was created
- `readAt`: date and time when the recipient read the share; null until read

## 2. Relationships

### RATED
`(User)-[:RATED {rating, createdAt, updatedAt}]->(Movie)`

A user rates a movie.

- `rating`: user's rating
- `createdAt`: date and time when the rating was created
- `updatedAt`: date and time when the rating was last updated

### HAS_GENRE
`(Movie)-[:HAS_GENRE]->(Genre)`

Associates a movie with a genre.

### WATCHLIST
`(User)-[:WATCHLIST]->(Movie)`

Indicates that a movie is in a user's watchlist.

The current application query does not store relationship properties.

### FRIEND
`(User)-[:FRIEND]-(User)`

Represents a friendship between two users.

The application queries this relationship without a direction and create it without properties. It is treated as an undirected friendship.

### SENT
`(User)-[:SENT]->(Share)`

Identifies the user who sent a share.

### RECEIVED_BY
`(Share)-[:RECEIVED_BY]->(User)`

Identifies the recipient of a share.

### SHARES_MOVIE
`(Share)-[:SHARES_MOVIE]->(Movie)`

Identifies the movie included in a share.

## 3. Graph Diagram

```mermaid
graph TD
    Sender["User (sender)"]
    Recipient["User (recipient)"]
    Movie["Movie"]
    Genre["Genre"]
    Share["Share"]

    Sender -->|RATED| Movie
    Sender -->|WATCHLIST| Movie
    Movie -->|HAS_GENRE| Genre
    Sender ---|FRIEND| Recipient

    Sender -->|SENT| Share
    Share -->|RECEIVED_BY| Recipient
    Share -->|SHARES_MOVIE| Movie
```

## 4. Constraints

The database schema defines the following uniqueness constraints:

- `User.id`
- `User.email`
- `Movie.id`
- `Genre.id`

## 5. Indexes

The database schema defines the following indexes:

- `Movie.title`
- `Genre.name`

## 6. Database

- Database: `neo4j`
- Engine: Neo4j 5 Community

## 7. Implementation Notes

- Friendship is queried as an undirected relationship.
- Watchlist relationships are created without properties by the current application implementation.
- Rating creation initializes `createdAt`; rating updates set `updatedAt`.
- Sharing is allowed only between friends.
- A share connects its sender, recipient, and movie through the `SENT`, `RECEIVED_BY`, and `SHARES_MOVIE` relationships.
- Seed scripts may contain additional relationship properties, such as `createdAt` on `WATCHLIST` or `FRIEND`. This document describes the current application write queries.
