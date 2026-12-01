package com.neo4flix.userservice.user;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.ZonedDateTime;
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
import com.neo4flix.userservice.user.UserDtos.*;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;

/**
 * Web layer only: routing, security rules, validation, error format.
 * UserService is mocked.
 */
@WebMvcTest(UserController.class)
@Import(SecurityConfig.class)
class UserControllerTest {

	@Autowired
	MockMvc mvc;

	@MockitoBean
	UserService userService;

	private static RequestPostProcessor gatewayUser() {
		return request -> {
			request.addHeader("X-User-Id", "user-1");
			request.addHeader("X-User-Email", "alice@example.com");
			request.addHeader("X-User-Role", "USER");
			return request;
		};
	}

	@Test
	void meNeedsToken() throws Exception {
		mvc.perform(get("/users/me")).andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.status").value(401));
	}

	@Test
	void meReturnsProfileOfGatewayUser() throws Exception {
		when(userService.getProfile("user-1"))
				.thenReturn(new ProfileResponse("user-1", "alice@example.com", "Alice", false));
		mvc.perform(get("/users/me").with(gatewayUser()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.id").value("user-1"))
				.andExpect(jsonPath("$.email").value("alice@example.com"))
				.andExpect(jsonPath("$.displayName").value("Alice"))
				.andExpect(jsonPath("$.twoFactorEnabled").value(false))
				.andExpect(jsonPath("$.passwordHash").doesNotExist())
				.andExpect(jsonPath("$.totpSecret").doesNotExist());
	}

	@Test
	void updateReturnsUpdatedProfile() throws Exception {
		when(userService.updateProfile(eq("user-1"), any()))
				.thenReturn(new ProfileResponse("user-1", "alice@example.com", "Alice B.", false));
		mvc.perform(put("/users/me").with(gatewayUser()).contentType(MediaType.APPLICATION_JSON)
				.content("{\"displayName\":\"Alice B.\"}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.displayName").value("Alice B."));
	}

	@Test
	void blankDisplayNameGivesProblemDetail400() throws Exception {
		mvc.perform(put("/users/me").with(gatewayUser()).contentType(MediaType.APPLICATION_JSON)
				.content("{\"displayName\":\"  \"}"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.detail").value("displayName is required"));
		verify(userService, never()).updateProfile(any(), any());
	}

	@Test
	void tooLongDisplayNameGives400() throws Exception {
		mvc.perform(put("/users/me").with(gatewayUser()).contentType(MediaType.APPLICATION_JSON)
				.content("{\"displayName\":\"" + "a".repeat(51) + "\"}"))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.detail").value("displayName must be at most 50 characters"));
	}

	@Test
	void userIdWithoutRoleGives401() throws Exception {
		mvc.perform(get("/users/me").header("X-User-Id", "user-1")).andExpect(status().isUnauthorized());
	}

	@Test
	void ratingsNeedToken() throws Exception {
		mvc.perform(get("/users/me/ratings")).andExpect(status().isUnauthorized());
	}

	@Test
	void ratingsReturnContractShape() throws Exception {
		MovieSummary matrix = new MovieSummary("movie-001", "The Matrix", 1999, List.of("Science Fiction"), 4.5, 2,
				"https://image.tmdb.org/t/p/w342/matrix.jpg");
		when(userService.getRatings("user-1")).thenReturn(List.of(
				new MyRatingResponse(matrix, 5, ZonedDateTime.parse("2026-11-15T10:00:00Z"))));
		mvc.perform(get("/users/me/ratings").with(gatewayUser()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[0].movie.id").value("movie-001"))
				.andExpect(jsonPath("$[0].movie.title").value("The Matrix"))
				.andExpect(jsonPath("$[0].movie.releaseYear").value(1999))
				.andExpect(jsonPath("$[0].movie.genres[0]").value("Science Fiction"))
				.andExpect(jsonPath("$[0].movie.averageRating").value(4.5))
				.andExpect(jsonPath("$[0].movie.ratingCount").value(2))
				.andExpect(jsonPath("$[0].movie.posterUrl").value("https://image.tmdb.org/t/p/w342/matrix.jpg"))
				.andExpect(jsonPath("$[0].score").value(5))
				.andExpect(jsonPath("$[0].updatedAt").value("2026-11-15T10:00:00Z"));
	}

	@Test
	void deleteNeedsToken() throws Exception {
		mvc.perform(delete("/users/me")).andExpect(status().isUnauthorized());
		verify(userService, never()).deleteAccount(any());
	}

	@Test
	void deleteRemovesGatewayUserAndGives204() throws Exception {
		mvc.perform(delete("/users/me").with(gatewayUser()))
				.andExpect(status().isNoContent());
		verify(userService).deleteAccount("user-1");
	}

	@Test
	void friendsNeedAuthentication() throws Exception {
		mvc.perform(get("/users/me/friends"))
				.andExpect(status().isUnauthorized());

		verify(userService, never()).getFriends(any());
	}

	@Test
	void friendsReturnListOfFriends() throws Exception {
		when(userService.getFriends("user-1")).thenReturn(List.of(
				new FriendResponse("user-2", "bob@example.com", "Bob"),
				new FriendResponse("user-3", "carol@example.com", "Carol")));

		mvc.perform(get("/users/me/friends").with(gatewayUser()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.length()").value(2))
				.andExpect(jsonPath("$[0].id").value("user-2"))
				.andExpect(jsonPath("$[0].email").value("bob@example.com"))
				.andExpect(jsonPath("$[0].displayName").value("Bob"))
				.andExpect(jsonPath("$[1].id").value("user-3"));

		verify(userService).getFriends("user-1");
	}

	@Test
	void addFriendNeedsAuthentication() throws Exception {
		mvc.perform(post("/users/me/friends")
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"email\":\"bob@example.com\"}"))
				.andExpect(status().isUnauthorized());

		verify(userService, never()).addFriend(any(), any());
	}

	@Test
	void addFriendUsesAuthenticatedUserAndReturns204() throws Exception {
		mvc.perform(post("/users/me/friends")
				.with(gatewayUser())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"email\":\"bob@example.com\"}"))
				.andExpect(status().isNoContent());

		verify(userService).addFriend("user-1", "bob@example.com");
	}

	@Test
	void addFriendRejectsInvalidEmail() throws Exception {
		mvc.perform(post("/users/me/friends")
				.with(gatewayUser())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"email\":\"not-an-email\"}"))
				.andExpect(status().isBadRequest());

		verify(userService, never()).addFriend(any(), any());
	}

	@Test
	void addFriendRejectsBlankEmail() throws Exception {
		mvc.perform(post("/users/me/friends")
				.with(gatewayUser())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"email\":\"   \"}"))
				.andExpect(status().isBadRequest());

		verify(userService, never()).addFriend(any(), any());
	}

	@Test
	void removeFriendNeedsAuthentication() throws Exception {
		mvc.perform(delete("/users/me/friends/user-2"))
				.andExpect(status().isUnauthorized());

		verify(userService, never()).removeFriend(any(), any());
	}

	@Test
	void removeFriendUsesAuthenticatedUserAndReturns204() throws Exception {
		mvc.perform(delete("/users/me/friends/user-2").with(gatewayUser()))
				.andExpect(status().isNoContent());

		verify(userService).removeFriend("user-1", "user-2");
	}
}
