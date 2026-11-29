package com.neo4flix.userservice.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import com.neo4flix.userservice.user.UserDtos.*;

import static org.mockito.Mockito.never;
import org.springframework.http.HttpStatus;

class UserServiceTest {

	private final UserRepository users = mock(UserRepository.class);
	private final RatingHistoryRepository ratingHistory = mock(RatingHistoryRepository.class);
	private final UserService service = new UserService(users, ratingHistory);

	@Test
	void updateTrimsDisplayName() {
		User alice = new User();
		alice.setId("user-1");
		alice.setDisplayName("Alice");
		when(users.findById("user-1")).thenReturn(Optional.of(alice));
		when(users.save(any())).thenAnswer(inv -> inv.getArgument(0));

		ProfileResponse res = service.updateProfile("user-1", new UpdateProfileRequest("  Alice B.  "));

		assertThat(res.displayName()).isEqualTo("Alice B.");
	}

	@Test
	void unknownUserGives404() {
		when(users.findById("gone")).thenReturn(Optional.empty());

		assertThatThrownBy(() -> service.getProfile("gone"))
				.isInstanceOf(ResponseStatusException.class)
				.hasMessageContaining("404");
	}

	@Test
	void ratingsComeFromRatingHistory() {
		when(ratingHistory.findByUser("user-1")).thenReturn(List.of());

		assertThat(service.getRatings("user-1")).isEmpty();
		verify(ratingHistory).findByUser("user-1");
	}

	@Test
	void deleteRemovesUserWithRelationships() {
		service.deleteAccount("user-1");

		verify(users).deleteWithRelationships("user-1");
	}

	@Test
	void getFriendsReturnsFriendsOfCurrentUser() {
		User alice = new User();
		alice.setId("user-2");
		alice.setEmail("alice@example.com");
		alice.setDisplayName("Alice");

		when(users.findById("user-1")).thenReturn(Optional.of(new User()));
		when(users.findFriends("user-1")).thenReturn(List.of(
				new FriendProjection() {
					public String getId() {
						return "user-2";
					}

					public String getEmail() {
						return "alice@example.com";
					}

					public String getDisplayName() {
						return "Alice";
					}
				}));

		List<FriendResponse> friends = service.getFriends("user-1");

		assertThat(friends).hasSize(1);
		assertThat(friends.get(0).id()).isEqualTo("user-2");
		assertThat(friends.get(0).email()).isEqualTo("alice@example.com");
		assertThat(friends.get(0).displayName()).isEqualTo("Alice");

		verify(users).findFriends("user-1");
	}

	@Test
	void addFriendFindsUserByNormalizedEmail() {
		User me = new User();
		me.setId("user-1");

		User friend = new User();
		friend.setId("user-2");

		when(users.findById("user-1")).thenReturn(Optional.of(me));
		when(users.findByEmail("alice@example.com")).thenReturn(Optional.of(friend));

		service.addFriend("user-1", " Alice@Example.com ");

		verify(users).findByEmail("alice@example.com");
		verify(users).addFriend("user-1", "user-2");
	}

	@Test
	void addFriendRejectsUnknownEmail() {
		User me = new User();
		me.setId("user-1");

		when(users.findById("user-1")).thenReturn(Optional.of(me));
		when(users.findByEmail("unknown@example.com")).thenReturn(Optional.empty());

		assertThatThrownBy(() -> service.addFriend("user-1", "unknown@example.com"))
				.isInstanceOf(ResponseStatusException.class)
				.hasMessageContaining("404");

		verify(users, never()).addFriend(any(), any());
	}

	@Test
	void addFriendRejectsSelf() {
		User me = new User();
		me.setId("user-1");

		when(users.findById("user-1")).thenReturn(Optional.of(me));
		when(users.findByEmail("me@example.com")).thenReturn(Optional.of(me));

		assertThatThrownBy(() -> service.addFriend("user-1", "me@example.com"))
				.isInstanceOf(ResponseStatusException.class)
				.hasMessageContaining("400");

		verify(users, never()).addFriend(any(), any());
	}

	@Test
	void removeFriendRemovesOnlyFriendship() {
		when(users.findById("user-1")).thenReturn(Optional.of(new User()));

		service.removeFriend("user-1", "user-2");

		verify(users).removeFriend("user-1", "user-2");
		verify(users, never()).deleteWithRelationships(any());
	}

	@Test
	void removeFriendRejectsSelf() {
		when(users.findById("user-1")).thenReturn(Optional.of(new User()));

		assertThatThrownBy(() -> service.removeFriend("user-1", "user-1"))
				.isInstanceOf(ResponseStatusException.class)
				.hasMessageContaining("400");

		verify(users, never()).removeFriend(any(), any());
	}

	@Test
	void getFriendsRejectsUnknownCurrentUser() {
		when(users.findById("missing")).thenReturn(Optional.empty());

		assertThatThrownBy(() -> service.getFriends("missing"))
				.isInstanceOf(ResponseStatusException.class)
				.hasMessageContaining("404");

		verify(users, never()).findFriends(any());
	}
}
