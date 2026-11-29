package com.neo4flix.userservice.share;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.neo4j.core.Neo4jClient;

import com.neo4flix.userservice.user.User;
import com.neo4flix.userservice.user.UserRepository;

@SpringBootTest(properties = {
        "app.jwt.secret=test-secret-for-unit-tests-only-0123456789"
})
class ShareRepositoryIntegrationTest {

    @Autowired
    private ShareRepository shares;

    @Autowired
    private UserRepository users;

    @Autowired
    private Neo4jClient neo4jClient;

    private String aliceId;
    private String bobId;
    private String movieId;

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString();

        User alice = new User();
        alice.setEmail("alice-" + suffix + "@test.local");
        alice.setDisplayName("Alice " + suffix);
        alice.setRole("USER");

        User bob = new User();
        bob.setEmail("bob-" + suffix + "@test.local");
        bob.setDisplayName("Bob " + suffix);
        bob.setRole("USER");

        aliceId = users.save(alice).getId();
        bobId = users.save(bob).getId();

        users.addFriend(aliceId, bobId);

        movieId = "test-movie-" + suffix;

        neo4jClient.query("""
                CREATE (:Movie {
                    id: $movieId,
                    title: 'Integration Test Movie',
                    releaseYear: 2026
                })
                """)
                .bind(movieId).to("movieId")
                .run();
    }

    @AfterEach
    void tearDown() {
        if (aliceId != null) {
            neo4jClient.query("""
                    MATCH (u:User {id: $userId})-[:SENT]->(s:Share)
                    DETACH DELETE s
                    """)
                    .bind(aliceId).to("userId")
                    .run();

            users.deleteWithRelationships(aliceId);
        }

        if (bobId != null) {
            users.deleteWithRelationships(bobId);
        }

        if (movieId != null) {
            neo4jClient.query("""
                    MATCH (m:Movie {id: $movieId})
                    DETACH DELETE m
                    """)
                    .bind(movieId).to("movieId")
                    .run();
        }
    }

    @Test
    void sendShareCreatesShareAndReturnsDetails() {
        ShareSummaryProjection share = shares.sendShare(
                aliceId,
                bobId,
                movieId,
                "You should watch this!")
                .orElseThrow();

        assertThat(share.getId()).isNotBlank();
        assertThat(share.getMessage()).isEqualTo("You should watch this!");
        assertThat(share.getCreatedAt()).isNotNull();
        assertThat(share.getReadAt()).isNull();

        assertThat(share.getSenderId()).isEqualTo(aliceId);
        assertThat(share.getRecipientId()).isEqualTo(bobId);
        assertThat(share.getMovieId()).isEqualTo(movieId);
        assertThat(share.getMovieTitle()).isEqualTo("Integration Test Movie");
        assertThat(share.getMovieReleaseYear()).isEqualTo(2026);
    }

    @Test
    void receivedAndSentSharesReturnTheShare() {
        ShareSummaryProjection share = shares.sendShare(
                aliceId,
                bobId,
                movieId,
                "Check this movie!")
                .orElseThrow();

        assertThat(shares.findSentShares(aliceId))
                .extracting(ShareSummaryProjection::getId)
                .containsExactly(share.getId());

        assertThat(shares.findReceivedShares(bobId))
                .extracting(ShareSummaryProjection::getId)
                .containsExactly(share.getId());
    }

    @Test
    void onlyRecipientCanMarkShareAsRead() {
        ShareSummaryProjection share = shares.sendShare(
                aliceId,
                bobId,
                movieId,
                "Hello!")
                .orElseThrow();

        assertThat(shares.markAsRead(aliceId, share.getId())).isEmpty();

        Share updated = shares.markAsRead(bobId, share.getId())
                .orElseThrow();

        assertThat(updated.getReadAt()).isNotNull();

        ShareSummaryProjection received = shares.findReceivedShares(bobId)
                .get(0);

        assertThat(received.getReadAt()).isNotNull();
    }
}
