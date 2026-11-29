package com.neo4flix.userservice.share;

import java.util.Optional;

import org.springframework.data.neo4j.repository.Neo4jRepository;
import org.springframework.data.neo4j.repository.query.Query;
import org.springframework.data.repository.query.Param;

public interface ShareRepository
        extends Neo4jRepository<Share, String>, ShareRepositoryCustom {

    @Query("""
            MATCH (recipient:User {id: $userId})<-[:RECEIVED_BY]-(share:Share {id: $shareId})
            SET share.readAt = coalesce(share.readAt, datetime())
            RETURN share
            """)
    Optional<Share> markAsRead(
            @Param("userId") String userId,
            @Param("shareId") String shareId);

    @Query("""
            MATCH (movie:Movie {id: $movieId})
            RETURN count(movie) > 0
            """)
    boolean movieExists(@Param("movieId") String movieId);
}