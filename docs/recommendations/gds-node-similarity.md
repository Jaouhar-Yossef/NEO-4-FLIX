# Recommendation Engine — GDS Node Similarity

## Overview

The recommendation service uses Neo4j Graph Data Science (GDS) Node Similarity to identify users with similar movie-rating behavior.

The algorithm compares users based on the movies they have rated.

## Graph Model

The recommendation algorithm uses two node types:

- `User`: represents a registered user, identified by `id`.
- `Movie`: represents a movie, with `id`, `title`, and `releaseYear`.

Movies can also have `HAS_GENRE` relationships with `Genre` nodes.

Users and movies are connected through `RATED` relationships:

```cypher
(:User)-[:RATED {
    rating,
    createdAt,
    updatedAt
}]->(:Movie)
```

The rating service creates and updates these relationships using Cypher.

## GDS Graph Projection

The repository uses the following Cypher query:

```cypher
CALL gds.graph.project(
    $graphName,
    ['User', 'Movie'],
    {
        RATED: {
            orientation: 'NATURAL'
        }
    }
)
YIELD graphName
RETURN graphName
```

A unique graph name is generated for each request to avoid collisions between concurrent requests.

For each personalized recommendation request, the repository creates a temporary in-memory graph using native GDS projection.

## Node Similarity Algorithm

The repository executes the GDS Node Similarity algorithm:

```cypher
CALL gds.nodeSimilarity.stream(
    $graphName,
    {
        topK: 1000,
        similarityCutoff: 0.0
    }
)
YIELD node1, node2, similarity
```

Node Similarity compares graph nodes based on their shared neighbors.

For users, shared neighbors represent movies that both users have rated.

The repository filters the results to identify users similar to the requesting user.

The GDS similarity score is adjusted using the average absolute difference between the users' ratings for their shared movies:

```text
adjustedSimilarity =
    similarity / (1 + averageAbsoluteRatingDifference)
```

This gives higher adjusted similarity to users whose ratings are closer.

## Recommendation Generation

After identifying similar users, the repository:

1. Finds movies rated at least 4 by similar users.
2. Excludes movies already rated by the requesting user.
3. Applies release-year and genre filters.
4. Calculates recommendation scores using adjusted similarity and candidate movie ratings.
5. Sorts the results and applies pagination.

If the user has no rating history, the service falls back to popular recommendations.

## Graph Cleanup

The repository drops the temporary GDS graph in a `finally` block after processing the request:

```cypher
CALL gds.graph.drop($graphName, false)
```

This ensures that the temporary graph is removed even if recommendation processing fails.

## Validation

The implementation is covered by:

- `RecommendationRepositoryIntegrationTest`
- `RecommendationServiceTest`

The tests validate personalized recommendations, pagination, and fallback behavior.

The implementation was tested with Neo4j 5.26 and GDS 2.13.

