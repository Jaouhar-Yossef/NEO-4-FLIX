package com.neo4flix.userservice.share;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import com.neo4flix.userservice.share.ShareDtos.SendShareRequest;
import com.neo4flix.userservice.share.ShareDtos.ShareResponse;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/users/me/shares")
@RequiredArgsConstructor
public class ShareController {

    private final ShareService shareService;

    @PostMapping
    public ResponseEntity<ShareResponse> sendShare(
            @AuthenticationPrincipal String userId,
            @Valid @RequestBody SendShareRequest request) {

        ShareResponse response = shareService.sendShare(userId, request);

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/received")
    public List<ShareResponse> getReceivedShares(
            @AuthenticationPrincipal String userId) {

        return shareService.getReceivedShares(userId);
    }

    @GetMapping("/sent")
    public List<ShareResponse> getSentShares(
            @AuthenticationPrincipal String userId) {

        return shareService.getSentShares(userId);
    }

    @PatchMapping("/{shareId}/read")
    public ResponseEntity<Void> markAsRead(
            @AuthenticationPrincipal String userId,
            @PathVariable String shareId) {

        shareService.markAsRead(userId, shareId);

        return ResponseEntity.noContent().build();
    }
}
