package com.neo4flix.recommendationservice.recommendation;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.neo4j.driver.Value;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.neo4j.core.Neo4jClient;
import org.springframework.stereotype.Repository;

import com.neo4flix.recommendationservice.recommendation.RecommendationDtos.RecommendationResponse;

@Repository
public class RecommendationRepository {

    public record PersonalizedResult(
            List<RecommendationResponse> recommendations,
            long totalElements) {
    }

    private static final Logger log = LoggerFactory.getLogger(RecommendationRepository.class);

    private final Neo4jClient neo4jClient;

    public RecommendationRepository(Neo4jClient neo4jClient) {
        this.neo4jClient = neo4jClient;
    }

    public boolean userExists(String userId) {
        return neo4jClient.query("""
                MATCH (u:User {id: $userId})
                RETURN count(u) > 0 AS result
                """)
                .bind(userId).to("userId")
                .fetchAs(Boolean.class)
                .one()
                .orElse(false);
    }

    public boolean hasRatings(String userId) {
        return neo4jClient.query("""
                MATCH (:User {id: $userId})-[r:RATED]->(:Movie)
                RETURN count(r) > 0 AS result
                """)
                .bind(userId).to("userId")
                .fetchAs(Boolean.class)
                .one()
                .orElse(false);
    }

    public PersonalizedResult getPersonalizedRecommendations(
            String userId,
            String genre,
            int year,
            int skip,
            int limit) {

        String graphName = "recommendation-" + UUID.randomUUID().toString().replace("-", "");
        boolean graphCreated = false;

        try {
            neo4jClient.query("""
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
                    """)
                    .bind(graphName).to("graphName")
                    .fetch()
                    .one()
                    .orElseThrow(() -> new IllegalStateException(
                            "GDS graph projection returned no result"));

            graphCreated = true;

            return neo4jClient.query("""
                                   CALL gds.nodeSimilarity.stream(
                                       $graphName,
                                       {
                                           topK: 1000,
                                           similarityCutoff: 0.0
                                       }
                                   )
                                   YIELD node1, node2, similarity

                                   WITH gds.util.asNode(node1) AS sourceUser,
                                        gds.util.asNode(node2) AS targetUser,
                                        similarity

                                   WHERE sourceUser:User
                                     AND sourceUser.id = $userId
                                     AND targetUser:User

                                   MATCH (sourceUser)-[my:RATED]->(shared:Movie)
                                         <-[their:RATED]-(targetUser)

                                   WITH targetUser,
                                        similarity,
                                        avg(abs(
                                            toFloat(my.rating) - toFloat(their.rating)
                                        )) AS avgDifference

                                   WITH targetUser,
                                        similarity / (1.0 + avgDifference) AS adjustedSimilarity

                                   MATCH (targetUser)-[candidateRating:RATED]->(movie:Movie)

                                   WHERE candidateRating.rating >= 4
                                     AND NOT EXISTS {
                                         MATCH (:User {id: $userId})-[:RATED]->(movie)
                                     }
                                     AND ($year = -1 OR movie.releaseYear = $year)
                                     AND (
                                         $genre = ''
                                         OR EXISTS {
                                             MATCH (movie)-[:HAS_GENRE]->(filterGenre:Genre)
                                             WHERE toLower(filterGenre.name) = toLower($genre)
                                         }
                                     )

                                   WITH movie,
                                        collect(DISTINCT {
                                            userId: targetUser.id,
                                            similarity: adjustedSimilarity,
                                            rating: toFloat(candidateRating.rating)
                                        }) AS supporters

                                   WITH movie,
                    supporters,
                    reduce(
                        weighted = 0.0,
                        item IN supporters |
                        weighted + item.similarity * item.rating
                    ) AS relevanceScore,
                    size(supporters) AS similarUsersCount

                                   CALL (movie) {
                                       OPTIONAL MATCH (:User)-[r:RATED]->(movie)
                                       RETURN avg(r.rating) AS averageRating,
                                              count(r) AS ratingCount
                                   }

                                   OPTIONAL MATCH (movie)-[:HAS_GENRE]->(g:Genre)

                                   WITH movie,
                                        relevanceScore,
                                        similarUsersCount,
                                        averageRating,
                                        ratingCount,
                                        collect(DISTINCT g.name) AS genres

                                   WITH {
                                       id: movie.id,
                                       title: movie.title,
                                       releaseYear: movie.releaseYear,
                                       genres: genres,
                                       averageRating: averageRating,
                                       ratingCount: ratingCount,
                                       relevanceScore: relevanceScore,
                                       similarUsersCount: toInteger(similarUsersCount),
                                       posterUrl: movie.posterUrl
                                   } AS recommendation

                                   ORDER BY recommendation.relevanceScore DESC,
                                            recommendation.averageRating DESC,
                                            recommendation.ratingCount DESC,
                                            recommendation.title ASC

                                   WITH collect(recommendation) AS allRecommendations

                                   RETURN size(allRecommendations) AS totalElements,
                                          allRecommendations[$skip..($skip + $limit)]
                                              AS recommendations
                                   """)
                    .bind(graphName).to("graphName")
                    .bind(userId).to("userId")
                    .bind(genre).to("genre")
                    .bind(year).to("year")
                    .bind(skip).to("skip")
                    .bind(limit).to("limit")
                    .fetchAs(PersonalizedResult.class)
                    .mappedBy((types, record) -> {
                        long total = record.get("totalElements").asLong();

                        List<RecommendationResponse> recommendations = record.get("recommendations")
                                .asList(this::mapRecommendation);

                        return new PersonalizedResult(recommendations, total);
                    })
                    .one()
                    .orElseGet(() -> new PersonalizedResult(List.of(), 0L));

        } finally {
            if (graphCreated) {
                try {
                    neo4jClient.query("""
                            CALL gds.graph.drop($graphName, false)
                            YIELD graphName
                            RETURN graphName
                            """)
                            .bind(graphName).to("graphName")
                            .fetch()
                            .one();
                } catch (RuntimeException cleanupException) {
                    log.warn("Failed to drop GDS graph {}", graphName, cleanupException);
                }
            }
        }
    }

    public List<RecommendationResponse> findPopular(
            String userId,
            String genre,
            int year,
            int skip,
            int limit) {

        return new ArrayList<>(neo4jClient.query("""
                MATCH (movie:Movie)
                WHERE ($year = -1 OR movie.releaseYear = $year)
                  AND (
                      $genre = ''
                      OR EXISTS {
                          MATCH (movie)-[:HAS_GENRE]->(filterGenre:Genre)
                          WHERE toLower(filterGenre.name) = toLower($genre)
                      }
                  )
                  AND NOT EXISTS {
                      MATCH (:User {id: $userId})-[:RATED]->(movie)
                  }

                OPTIONAL MATCH (:User)-[r:RATED]->(movie)

                WITH movie,
                     avg(r.rating) AS averageRating,
                     count(r) AS ratingCount

                OPTIONAL MATCH (movie)-[:HAS_GENRE]->(g:Genre)

                WITH movie,
                     averageRating,
                     ratingCount,
                     collect(DISTINCT g.name) AS genres

                RETURN movie.id AS id,
                       movie.title AS title,
                       movie.releaseYear AS releaseYear,
                       genres,
                       averageRating,
                       ratingCount,
                       coalesce(averageRating, 0.0)
                           + 0.1 * log(1.0 + ratingCount) AS relevanceScore,
                       0 AS similarUsersCount,
                       movie.posterUrl AS posterUrl

                ORDER BY relevanceScore DESC,
                         ratingCount DESC,
                         title ASC

                SKIP $skip
                LIMIT $limit
                """)
                .bind(userId).to("userId")
                .bind(genre).to("genre")
                .bind(year).to("year")
                .bind(skip).to("skip")
                .bind(limit).to("limit")
                .fetchAs(RecommendationResponse.class)
                .mappedBy((types, record) -> mapRecommendation(record))
                .all());
    }

    public long countPopular(String userId, String genre, int year) {
        return neo4jClient.query("""
                MATCH (movie:Movie)
                WHERE ($year = -1 OR movie.releaseYear = $year)
                  AND (
                      $genre = ''
                      OR EXISTS {
                          MATCH (movie)-[:HAS_GENRE]->(filterGenre:Genre)
                          WHERE toLower(filterGenre.name) = toLower($genre)
                      }
                  )
                  AND NOT EXISTS {
                      MATCH (:User {id: $userId})-[:RATED]->(movie)
                  }
                RETURN count(movie) AS total
                """)
                .bind(userId).to("userId")
                .bind(genre).to("genre")
                .bind(year).to("year")
                .fetchAs(Long.class)
                .one()
                .orElse(0L);
    }

    private RecommendationResponse mapRecommendation(Value value) {
        return new RecommendationResponse(
                value.get("id").asString(),
                value.get("title").asString(),
                value.get("releaseYear").isNull()
                        ? null
                        : value.get("releaseYear").asInt(),
                value.get("genres").asList(Value::asString),
                value.get("averageRating").isNull()
                        ? null
                        : value.get("averageRating").asDouble(),
                value.get("ratingCount").asLong(),
                value.get("relevanceScore").asDouble(),
                value.get("similarUsersCount").asLong(),
                value.get("posterUrl").asString(null));
    }

    private RecommendationResponse mapRecommendation(
            org.neo4j.driver.Record record) {

        return mapRecommendation(
                org.neo4j.driver.Values.value(record.asMap()));
    }
}
