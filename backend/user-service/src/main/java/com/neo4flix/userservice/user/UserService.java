package com.neo4flix.userservice.user;

import java.util.List;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.neo4flix.userservice.user.UserDtos.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class UserService {

	private final UserRepository users;
	private final RatingHistoryRepository ratingHistory;

	public ProfileResponse getProfile(String userId) {
		return ProfileResponse.of(currentUser(userId));
	}

	public ProfileResponse updateProfile(String userId, UpdateProfileRequest req) {
		User user = currentUser(userId);
		user.setDisplayName(req.displayName().trim());
		return ProfileResponse.of(users.save(user));
	}

	public List<MyRatingResponse> getRatings(String userId) {
		return ratingHistory.findByUser(userId);
	}

	public void deleteAccount(String userId) {
		users.deleteWithRelationships(userId);
	}

	private User currentUser(String userId) {
		return users.findById(userId)
				.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "user not found"));
	}

	public List<FriendResponse> getFriends(String userId) {
		currentUser(userId);

		return users.findFriends(userId).stream()
				.map(friend -> new FriendResponse(
						friend.getId(),
						friend.getEmail(),
						friend.getDisplayName()))
				.toList();
	}

	public void addFriend(String userId, String email) {
		User me = currentUser(userId);

		User friend = users.findByEmail(email.trim().toLowerCase())
				.orElseThrow(() -> new ResponseStatusException(
						HttpStatus.NOT_FOUND, "user not found"));

		if (me.getId().equals(friend.getId())) {
			throw new ResponseStatusException(
					HttpStatus.BAD_REQUEST, "you cannot add yourself as a friend");
		}

		users.addFriend(me.getId(), friend.getId());
	}

	public void removeFriend(String userId, String friendId) {
		currentUser(userId);

		if (userId.equals(friendId)) {
			throw new ResponseStatusException(
					HttpStatus.BAD_REQUEST, "you cannot remove yourself as a friend");
		}

		users.removeFriend(userId, friendId);
	}
}
