package com.neo4flix.userservice.share;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.neo4j.core.Neo4jClient;
import org.springframework.stereotype.Repository;

@Repository
public class ShareRepositoryCustomImpl implements ShareRepositoryCustom {

    private final Neo4jClient neo4jClient;

    public ShareRepositoryCustomImpl(Neo4jClient neo4jClient) {
        this.neo4jClient = neo4jClient;
    }

    @Override
    public Optional<ShareSummaryProjection> sendShare(
            String senderId,
            String recipientId,
            String movieId,
            String message) {

        return neo4jClient.query("""
                MATCH (sender:User {id: $senderId})
                MATCH (recipient:User {id: $recipientId})
                MATCH (sender)-[:FRIEND]-(recipient)
                MATCH (movie:Movie {id: $movieId})

                CREATE (share:Share {
                    id: randomUUID(),
                    message: $message,
                    createdAt: datetime()
                })

                CREATE (sender)-[:SENT]->(share)
                CREATE (share)-[:RECEIVED_BY]->(recipient)
                CREATE (share)-[:SHARES_MOVIE]->(movie)

                RETURN share.id AS id,
                       share.message AS message,
                       share.createdAt AS createdAt,
                       share.readAt AS readAt,
                       sender.id AS senderId,
                       sender.email AS senderEmail,
                       sender.displayName AS senderDisplayName,
                       recipient.id AS recipientId,
                       recipient.email AS recipientEmail,
                       recipient.displayName AS recipientDisplayName,
                       movie.id AS movieId,
                       movie.title AS movieTitle,
                       movie.releaseYear AS movieReleaseYear
                """)
                .bind(senderId).to("senderId")
                .bind(recipientId).to("recipientId")
                .bind(movieId).to("movieId")
                .bind(message).to("message")
                .fetch()
                .one()
                .map(this::mapShare);
    }

    @Override
    public List<ShareSummaryProjection> findReceivedShares(String userId) {
        return neo4jClient.query("""
                MATCH (recipient:User {id: $userId})<-[:RECEIVED_BY]-(share:Share)
                MATCH (sender:User)-[:SENT]->(share)
                MATCH (share)-[:SHARES_MOVIE]->(movie:Movie)
                RETURN share.id AS id,
                       share.message AS message,
                       share.createdAt AS createdAt,
                       share.readAt AS readAt,
                       sender.id AS senderId,
                       sender.email AS senderEmail,
                       sender.displayName AS senderDisplayName,
                       recipient.id AS recipientId,
                       recipient.email AS recipientEmail,
                       recipient.displayName AS recipientDisplayName,
                       movie.id AS movieId,
                       movie.title AS movieTitle,
                       movie.releaseYear AS movieReleaseYear
                ORDER BY share.createdAt DESC
                """)
                .bind(userId).to("userId")
                .fetch()
                .all()
                .stream()
                .map(this::mapShare)
                .toList();
    }

    @Override
    public List<ShareSummaryProjection> findSentShares(String userId) {
        return neo4jClient.query("""
                MATCH (sender:User {id: $userId})-[:SENT]->(share:Share)
                MATCH (share)-[:RECEIVED_BY]->(recipient:User)
                MATCH (share)-[:SHARES_MOVIE]->(movie:Movie)
                RETURN share.id AS id,
                       share.message AS message,
                       share.createdAt AS createdAt,
                       share.readAt AS readAt,
                       sender.id AS senderId,
                       sender.email AS senderEmail,
                       sender.displayName AS senderDisplayName,
                       recipient.id AS recipientId,
                       recipient.email AS recipientEmail,
                       recipient.displayName AS recipientDisplayName,
                       movie.id AS movieId,
                       movie.title AS movieTitle,
                       movie.releaseYear AS movieReleaseYear
                ORDER BY share.createdAt DESC
                """)
                .bind(userId).to("userId")
                .fetch()
                .all()
                .stream()
                .map(this::mapShare)
                .toList();
    }

    private ShareSummaryProjection mapShare(java.util.Map<String, Object> row) {
        Instant createdAt = toInstant(row.get("createdAt"));
        Instant readAt = row.get("readAt") == null
                ? null
                : toInstant(row.get("readAt"));

        return new ShareSummaryProjection() {
            @Override
            public String getId() {
                return (String) row.get("id");
            }

            @Override
            public String getMessage() {
                return (String) row.get("message");
            }

            @Override
            public Instant getCreatedAt() {
                return createdAt;
            }

            @Override
            public Instant getReadAt() {
                return readAt;
            }

            @Override
            public String getSenderId() {
                return (String) row.get("senderId");
            }

            @Override
            public String getSenderEmail() {
                return (String) row.get("senderEmail");
            }

            @Override
            public String getSenderDisplayName() {
                return (String) row.get("senderDisplayName");
            }

            @Override
            public String getRecipientId() {
                return (String) row.get("recipientId");
            }

            @Override
            public String getRecipientEmail() {
                return (String) row.get("recipientEmail");
            }

            @Override
            public String getRecipientDisplayName() {
                return (String) row.get("recipientDisplayName");
            }

            @Override
            public String getMovieId() {
                return (String) row.get("movieId");
            }

            @Override
            public String getMovieTitle() {
                return (String) row.get("movieTitle");
            }

            @Override
            public Integer getMovieReleaseYear() {
                Object year = row.get("movieReleaseYear");
                return year == null ? null : ((Number) year).intValue();
            }
        };
    }

    private Instant toInstant(Object value) {
        if (value instanceof Instant instant) {
            return instant;
        }
        if (value instanceof java.time.ZonedDateTime dateTime) {
            return dateTime.toInstant();
        }
        if (value instanceof java.time.OffsetDateTime dateTime) {
            return dateTime.toInstant();
        }
        if (value instanceof org.neo4j.driver.types.IsoDuration) {
            throw new IllegalArgumentException("Unexpected temporal value");
        }
        if (value instanceof org.neo4j.driver.Value driverValue) {
            return driverValue.asZonedDateTime().toInstant();
        }
        throw new IllegalArgumentException(
                "Unsupported temporal value: " + value.getClass().getName());
    }
}
