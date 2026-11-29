package com.neo4flix.userservice.share;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.neo4flix.userservice.share.ShareDtos.SendShareRequest;
import com.neo4flix.userservice.share.ShareDtos.ShareResponse;
import com.neo4flix.userservice.user.UserRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class ShareService {

    private final ShareRepository shares;
    private final UserRepository users;

    public ShareResponse sendShare(String senderId, SendShareRequest request) {
        validateId(senderId, "senderId");
        validateId(request.recipientId(), "recipientId");
        validateId(request.movieId(), "movieId");

        if (senderId.equals(request.recipientId())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "you cannot share a movie with yourself");
        }

        if (!users.existsById(senderId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "sender not found");
        }

        if (!users.existsById(request.recipientId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "recipient not found");
        }

        if (!shares.movieExists(request.movieId())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "movie not found");
        }

        if (!users.areFriends(senderId, request.recipientId())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "you can only share movies with friends");
        }

        String message = request.message() == null ? "" : request.message().trim();

        ShareSummaryProjection share = shares.sendShare(
                senderId,
                request.recipientId(),
                request.movieId(),
                message)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "could not create share"));

        return ShareResponse.from(share);
    }

    public List<ShareResponse> getReceivedShares(String userId) {
        requireUser(userId);

        return shares.findReceivedShares(userId)
                .stream()
                .map(ShareResponse::from)
                .toList();
    }

    public List<ShareResponse> getSentShares(String userId) {
        requireUser(userId);

        return shares.findSentShares(userId)
                .stream()
                .map(ShareResponse::from)
                .toList();
    }

    public void markAsRead(String userId, String shareId) {
        requireUser(userId);
        validateId(shareId, "shareId");

        shares.markAsRead(userId, shareId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "received share not found"));
    }

    private void requireUser(String userId) {
        validateId(userId, "userId");

        if (!users.existsById(userId)) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "user not found");
        }
    }

    private void validateId(String value, String field) {
        if (value == null || value.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    field + " is required");
        }
    }
}
