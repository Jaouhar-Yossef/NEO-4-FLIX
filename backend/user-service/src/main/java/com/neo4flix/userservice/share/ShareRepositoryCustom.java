package com.neo4flix.userservice.share;

import java.util.List;
import java.util.Optional;

public interface ShareRepositoryCustom {

    Optional<ShareSummaryProjection> sendShare(
            String senderId,
            String recipientId,
            String movieId,
            String message);

    List<ShareSummaryProjection> findReceivedShares(String userId);

    List<ShareSummaryProjection> findSentShares(String userId);
}