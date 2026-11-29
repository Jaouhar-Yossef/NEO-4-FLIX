package com.neo4flix.userservice.share;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import com.neo4flix.userservice.share.ShareDtos.SendShareRequest;
import com.neo4flix.userservice.share.ShareDtos.ShareResponse;
import com.neo4flix.userservice.user.UserRepository;

class ShareServiceTest {

    private final ShareRepository shares = mock(ShareRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final ShareService service = new ShareService(shares, users);

    private void prepareValidShare() {
        when(users.existsById("sender-1")).thenReturn(true);
        when(users.existsById("recipient-1")).thenReturn(true);
        when(users.areFriends("sender-1", "recipient-1")).thenReturn(true);
        when(shares.movieExists("movie-1")).thenReturn(true);
    }

    private ShareSummaryProjection projection() {
        return new ShareSummaryProjection() {
            public String getId() { return "share-1"; }
            public String getMessage() { return "Watch this movie!"; }
            public Instant getCreatedAt() { return Instant.parse("2026-11-28T12:00:00Z"); }
            public Instant getReadAt() { return null; }

            public String getSenderId() { return "sender-1"; }
            public String getSenderEmail() { return "sender@example.com"; }
            public String getSenderDisplayName() { return "Sender"; }

            public String getRecipientId() { return "recipient-1"; }
            public String getRecipientEmail() { return "recipient@example.com"; }
            public String getRecipientDisplayName() { return "Recipient"; }

            public String getMovieId() { return "movie-1"; }
            public String getMovieTitle() { return "A Quiet Place"; }
            public Integer getMovieReleaseYear() { return 2018; }
        };
    }

    @Test
    void sendShareCreatesShareForFriend() {
        prepareValidShare();

       when(shares.sendShare(
        "sender-1", "recipient-1", "movie-1", "Watch this movie!"))
        .thenReturn(Optional.of(projection()));

        ShareResponse response = service.sendShare(
                "sender-1",
                new SendShareRequest(
                        "recipient-1", "movie-1", "Watch this movie!"));

        assertThat(response.id()).isEqualTo("share-1");
        assertThat(response.senderEmail()).isEqualTo("sender@example.com");
        assertThat(response.recipientEmail()).isEqualTo("recipient@example.com");
        assertThat(response.movieTitle()).isEqualTo("A Quiet Place");

        verify(shares).sendShare(
                "sender-1", "recipient-1", "movie-1", "Watch this movie!");
    }

    @Test
    void sendShareRejectsNonFriend() {
        prepareValidShare();
        when(users.areFriends("sender-1", "recipient-1")).thenReturn(false);

        assertThatThrownBy(() -> service.sendShare(
                "sender-1",
                new SendShareRequest("recipient-1", "movie-1", "Hello")))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("403");

        verify(shares, never()).sendShare(anyString(), anyString(), anyString(), anyString());
    }

    @Test
    void sendShareRejectsUnknownSender() {
        when(users.existsById("sender-1")).thenReturn(false);

        assertThatThrownBy(() -> service.sendShare(
                "sender-1",
                new SendShareRequest("recipient-1", "movie-1", "Hello")))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("404");

        verify(shares, never()).sendShare(anyString(), anyString(), anyString(), anyString());
    }

    @Test
    void sendShareRejectsUnknownRecipient() {
        when(users.existsById("sender-1")).thenReturn(true);
        when(users.existsById("recipient-1")).thenReturn(false);

        assertThatThrownBy(() -> service.sendShare(
                "sender-1",
                new SendShareRequest("recipient-1", "movie-1", "Hello")))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("404");

        verify(shares, never()).sendShare(anyString(), anyString(), anyString(), anyString());
    }

    @Test
    void sendShareRejectsUnknownMovie() {
        when(users.existsById("sender-1")).thenReturn(true);
        when(users.existsById("recipient-1")).thenReturn(true);
        when(shares.movieExists("movie-1")).thenReturn(false);

        assertThatThrownBy(() -> service.sendShare(
                "sender-1",
                new SendShareRequest("recipient-1", "movie-1", "Hello")))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("404");

        verify(shares, never()).sendShare(anyString(), anyString(), anyString(), anyString());
    }

    @Test
    void sendShareRejectsSelfSharing() {
        assertThatThrownBy(() -> service.sendShare(
                "sender-1",
                new SendShareRequest("sender-1", "movie-1", "Hello")))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("400");

        verify(shares, never()).sendShare(anyString(), anyString(), anyString(), anyString());
    }

    @Test
    void getReceivedSharesReturnsProjectionResponses() {
        when(users.existsById("recipient-1")).thenReturn(true);
        when(shares.findReceivedShares("recipient-1"))
                .thenReturn(List.of(projection()));

        List<ShareResponse> result = service.getReceivedShares("recipient-1");

        assertThat(result).hasSize(1);
        assertThat(result.get(0).id()).isEqualTo("share-1");
        assertThat(result.get(0).movieTitle()).isEqualTo("A Quiet Place");
    }

    @Test
    void getSentSharesReturnsProjectionResponses() {
        when(users.existsById("sender-1")).thenReturn(true);
        when(shares.findSentShares("sender-1"))
                .thenReturn(List.of(projection()));

        List<ShareResponse> result = service.getSentShares("sender-1");

        assertThat(result).hasSize(1);
        assertThat(result.get(0).id()).isEqualTo("share-1");
        assertThat(result.get(0).recipientId()).isEqualTo("recipient-1");
    }

    @Test
    void markAsReadUpdatesReceivedShare() {
        when(users.existsById("recipient-1")).thenReturn(true);
        when(shares.markAsRead("recipient-1", "share-1"))
                .thenReturn(Optional.of(new Share()));

        service.markAsRead("recipient-1", "share-1");

        verify(shares).markAsRead("recipient-1", "share-1");
    }

    @Test
    void markAsReadRejectsShareNotOwnedByUser() {
        when(users.existsById("sender-1")).thenReturn(true);
        when(shares.markAsRead("sender-1", "share-1"))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.markAsRead("sender-1", "share-1"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("404");
    }

    @Test
    void getReceivedSharesRejectsUnknownUser() {
        when(users.existsById("missing")).thenReturn(false);

        assertThatThrownBy(() -> service.getReceivedShares("missing"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("404");

        verify(shares, never()).findReceivedShares(anyString());
    }
}
