package com.neo4flix.userservice.share;

import java.time.Instant;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class ShareDtos {

    private ShareDtos() {
    }

    public record SendShareRequest(
            @NotBlank(message = "recipientId is required")
            String recipientId,

            @NotBlank(message = "movieId is required")
            String movieId,

            @Size(max = 280, message = "message must be at most 280 characters")
            String message
    ) {
    }

    public record ShareResponse(
            String id,
            String message,
            Instant createdAt,
            Instant readAt,

            String senderId,
            String senderEmail,
            String senderDisplayName,

            String recipientId,
            String recipientEmail,
            String recipientDisplayName,

            String movieId,
            String movieTitle,
            Integer movieReleaseYear
    ) {
        public static ShareResponse from(ShareSummaryProjection share) {
            return new ShareResponse(
                    share.getId(),
                    share.getMessage(),
                    share.getCreatedAt(),
                    share.getReadAt(),
                    share.getSenderId(),
                    share.getSenderEmail(),
                    share.getSenderDisplayName(),
                    share.getRecipientId(),
                    share.getRecipientEmail(),
                    share.getRecipientDisplayName(),
                    share.getMovieId(),
                    share.getMovieTitle(),
                    share.getMovieReleaseYear()
            );
        }
    }
}
