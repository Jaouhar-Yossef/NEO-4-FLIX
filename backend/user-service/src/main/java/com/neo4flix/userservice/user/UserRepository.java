package com.neo4flix.userservice.user;

import java.util.List;
import java.util.Optional;

import org.springframework.data.neo4j.repository.Neo4jRepository;
import org.springframework.data.neo4j.repository.query.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends Neo4jRepository<User, String> {

    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);

    /**
     * Deletes the user and every relationship touching it (RATED, WATCHLIST,
     * FRIEND, ...).
     */
    @Query("MATCH (u:User {id: $id}) DETACH DELETE u")
    void deleteWithRelationships(String id);

    @Query("""
            MATCH (:User {id: $userId})-[:FRIEND]-(friend:User)
            RETURN friend.id AS id,
                   friend.email AS email,
                   friend.displayName AS displayName
            ORDER BY toLower(friend.displayName), toLower(friend.email)
            """)
    List<FriendProjection> findFriends(@Param("userId") String userId);

    @Query("""
            MATCH (me:User {id: $userId}), (friend:User {id: $friendId})
            WHERE me <> friend
            MERGE (me)-[:FRIEND]-(friend)
            """)
    void addFriend(
            @Param("userId") String userId,
            @Param("friendId") String friendId);

    @Query("""
            MATCH (me:User {id: $userId})-[friendship:FRIEND]-(friend:User {id: $friendId})
            DELETE friendship
            """)
    void removeFriend(
            @Param("userId") String userId,
            @Param("friendId") String friendId);

    @Query("""
            MATCH (me:User {id: $userId})-[:FRIEND]-(friend:User {id: $friendId})
            RETURN count(*) > 0
            """)
    boolean areFriends(
            @Param("userId") String userId,
            @Param("friendId") String friendId);
}
