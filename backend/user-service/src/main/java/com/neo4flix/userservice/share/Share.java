package com.neo4flix.userservice.share;

import java.time.Instant;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import org.springframework.data.neo4j.core.schema.GeneratedValue;
import org.springframework.data.neo4j.core.schema.Id;
import org.springframework.data.neo4j.core.schema.Node;
import org.springframework.data.neo4j.core.support.UUIDStringGenerator;

@Node("Share")
@Getter
@Setter
@NoArgsConstructor
public class Share {

    @Id
    @GeneratedValue(UUIDStringGenerator.class)
    private String id;

    private String message;

    private Instant createdAt;

    private Instant readAt;
}

