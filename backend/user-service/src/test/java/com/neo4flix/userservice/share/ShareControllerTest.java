package com.neo4flix.userservice.share;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import com.neo4flix.userservice.security.SecurityConfig;
import com.neo4flix.userservice.share.ShareDtos.*;

@WebMvcTest(ShareController.class)
@Import(SecurityConfig.class)
class ShareControllerTest {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    ShareService shareService;

    private static RequestPostProcessor gatewayUser() {
        return request -> {
            request.addHeader("X-User-Id", "sender-1");
            request.addHeader("X-User-Email", "sender@example.com");
            request.addHeader("X-User-Role", "USER");
            return request;
        };
    }

    private static ShareResponse response() {
        return new ShareResponse(
                "share-1",
                "Watch this movie!",
                Instant.parse("2026-11-28T12:00:00Z"),
                null,
                "sender-1",
                "sender@example.com",
                "Sender",
                "recipient-1",
                "recipient@example.com",
                "Recipient",
                "movie-1",
                "A Quiet Place",
                2018
        );
    }

    @Test
    void sendShareNeedsAuthentication() throws Exception {
        mvc.perform(post("/users/me/shares")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "recipientId": "recipient-1",
                                  "movieId": "movie-1",
                                  "message": "Hello"
                                }
                                """))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(shareService);
    }

    @Test
    void sendShareReturnsCreated() throws Exception {
        when(shareService.sendShare(eq("sender-1"), any(SendShareRequest.class)))
                .thenReturn(response());

        mvc.perform(post("/users/me/shares")
                        .with(gatewayUser())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "recipientId": "recipient-1",
                                  "movieId": "movie-1",
                                  "message": "Watch this movie!"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value("share-1"))
                .andExpect(jsonPath("$.senderId").value("sender-1"))
                .andExpect(jsonPath("$.recipientId").value("recipient-1"))
                .andExpect(jsonPath("$.movieTitle").value("A Quiet Place"));

        verify(shareService).sendShare(eq("sender-1"), any(SendShareRequest.class));
    }

    @Test
    void sendShareRejectsBlankRecipientId() throws Exception {
        mvc.perform(post("/users/me/shares")
                        .with(gatewayUser())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "recipientId": " ",
                                  "movieId": "movie-1",
                                  "message": "Hello"
                                }
                                """))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(shareService);
    }

    @Test
    void sendShareRejectsBlankMovieId() throws Exception {
        mvc.perform(post("/users/me/shares")
                        .with(gatewayUser())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "recipientId": "recipient-1",
                                  "movieId": " ",
                                  "message": "Hello"
                                }
                                """))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(shareService);
    }

    @Test
    void sendShareRejectsMessageLongerThan280Characters() throws Exception {
        String message = "a".repeat(281);

        mvc.perform(post("/users/me/shares")
                        .with(gatewayUser())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "recipientId": "recipient-1",
                                  "movieId": "movie-1",
                                  "message": "%s"
                                }
                                """.formatted(message)))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(shareService);
    }

    @Test
    void getReceivedSharesNeedsAuthentication() throws Exception {
        mvc.perform(get("/users/me/shares/received"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(shareService);
    }

    @Test
    void getReceivedSharesReturnsList() throws Exception {
        when(shareService.getReceivedShares("sender-1"))
                .thenReturn(List.of(response()));

        mvc.perform(get("/users/me/shares/received").with(gatewayUser()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value("share-1"))
                .andExpect(jsonPath("$[0].movieTitle").value("A Quiet Place"));

        verify(shareService).getReceivedShares("sender-1");
    }

    @Test
    void getSentSharesReturnsList() throws Exception {
        when(shareService.getSentShares("sender-1"))
                .thenReturn(List.of(response()));

        mvc.perform(get("/users/me/shares/sent").with(gatewayUser()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value("share-1"))
                .andExpect(jsonPath("$[0].recipientId").value("recipient-1"));

        verify(shareService).getSentShares("sender-1");
    }

    @Test
    void markAsReadNeedsAuthentication() throws Exception {
        mvc.perform(patch("/users/me/shares/share-1/read"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(shareService);
    }

    @Test
    void markAsReadReturnsNoContent() throws Exception {
        mvc.perform(patch("/users/me/shares/share-1/read").with(gatewayUser()))
                .andExpect(status().isNoContent());

        verify(shareService).markAsRead("sender-1", "share-1");
    }
}
