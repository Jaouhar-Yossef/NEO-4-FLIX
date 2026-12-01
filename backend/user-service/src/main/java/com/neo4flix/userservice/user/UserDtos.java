package com.neo4flix.userservice.user;

import java.time.ZonedDateTime;
import java.util.List;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class UserDtos {

	private UserDtos() {
	}

	public record ProfileResponse(String id, String email, String displayName, boolean twoFactorEnabled) {
		static ProfileResponse of(User user) {
			return new ProfileResponse(user.getId(), user.getEmail(), user.getDisplayName(), user.isTwoFactorEnabled());
		}
	}

	// posterUrl: read from the Movie node (written by movie-service); null = none.
	public record MovieSummary(String id, String title, Integer releaseYear, List<String> genres,
			Double averageRating, long ratingCount, String posterUrl) {
	}

	public record MyRatingResponse(MovieSummary movie, int score, ZonedDateTime updatedAt) {
	}

	public record UpdateProfileRequest(
			@NotBlank(message = "displayName is required") @Size(max = 50, message = "displayName must be at most 50 characters") String displayName) {
	}

	public record FriendResponse(
			String id,
			String email,
			String displayName) {
	}

	public record AddFriendRequest(
			@NotBlank(message = "email is required") @Email(message = "invalid email format") String email) {
	}
}
