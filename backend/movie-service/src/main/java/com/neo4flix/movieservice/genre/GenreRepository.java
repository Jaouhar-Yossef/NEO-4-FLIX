package com.neo4flix.movieservice.genre;

import java.util.List;
import java.util.Optional;

import org.springframework.data.neo4j.repository.Neo4jRepository;
import org.springframework.data.neo4j.repository.query.Query;

public interface GenreRepository extends Neo4jRepository<Genre, String> {

    Optional<Genre> findByName(String name);

    @Query("""
            MATCH (g:Genre)
            RETURN DISTINCT g.name AS name
            ORDER BY name ASC
            """)
    List<String> findAllGenreNames();
}
