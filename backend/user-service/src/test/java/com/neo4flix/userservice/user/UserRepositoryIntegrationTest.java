package com.neo4flix.userservice.user;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties = {
        "app.jwt.secret=test-secret-for-unit-tests-only-0123456789"
})
class UserRepositoryIntegrationTest {

    @Autowired
    private UserRepository users;

    private String aliceId;
    private String bobId;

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
    }

    @AfterEach
    void tearDown() {
        if (aliceId != null) {
            users.deleteWithRelationships(aliceId);
        }
        if (bobId != null) {
            users.deleteWithRelationships(bobId);
        }
    }

    @Test
    void addFriendCreatesFriendshipVisibleFromBothSides() {
        users.addFriend(aliceId, bobId);

        assertThat(users.findFriends(aliceId))
                .extracting(FriendProjection::getId)
                .containsExactly(bobId);

        assertThat(users.findFriends(bobId))
                .extracting(FriendProjection::getId)
                .containsExactly(aliceId);
    }

    @Test
    void addFriendIsIdempotent() {
        users.addFriend(aliceId, bobId);
        users.addFriend(aliceId, bobId);
        users.addFriend(bobId, aliceId);

        assertThat(users.findFriends(aliceId))
                .extracting(FriendProjection::getId)
                .containsExactly(bobId);

        assertThat(users.findFriends(bobId))
                .extracting(FriendProjection::getId)
                .containsExactly(aliceId);
    }

    @Test
    void removeFriendRemovesRelationshipFromBothSides() {
        users.addFriend(aliceId, bobId);

        users.removeFriend(aliceId, bobId);

        assertThat(users.findFriends(aliceId)).isEmpty();
        assertThat(users.findFriends(bobId)).isEmpty();

        // Both User nodes must still exist.
        assertThat(users.findById(aliceId)).isPresent();
        assertThat(users.findById(bobId)).isPresent();
    }
}

