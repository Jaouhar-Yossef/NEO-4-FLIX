package com.neo4flix.userservice.share;

import java.time.Instant;

public interface ShareSummaryProjection {

    String getId();
    String getMessage();
    Instant getCreatedAt();
    Instant getReadAt();

    String getSenderId();
    String getSenderEmail();
    String getSenderDisplayName();

    String getRecipientId();
    String getRecipientEmail();
    String getRecipientDisplayName();

    String getMovieId();
    String getMovieTitle();
    Integer getMovieReleaseYear();
}
