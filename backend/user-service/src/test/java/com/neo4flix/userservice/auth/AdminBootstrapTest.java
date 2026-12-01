package com.neo4flix.userservice.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.neo4flix.userservice.user.User;
import com.neo4flix.userservice.user.UserRepository;

class AdminBootstrapTest {

	// Test-only placeholder that passes the password policy; not a real credential.
	private static final String STRONG = "Placeholder-Pass1";

	private final UserRepository users = mock(UserRepository.class);
	private final PasswordEncoder encoder = mock(PasswordEncoder.class);

	private AdminBootstrap bootstrap(String email, String password) {
		return new AdminBootstrap(users, encoder, email, password);
	}

	@Test
	void doesNothingWhenNotConfigured() {
		bootstrap("", "").run(null);
		bootstrap("admin@example.com", "").run(null);
		bootstrap("", STRONG).run(null);

		verify(users, never()).save(any());
		verify(users, never()).findByEmail(any());
	}

	@Test
	void refusesToStartWithAWeakPassword() {
		assertThatThrownBy(() -> bootstrap("admin@example.com", "weak").run(null))
				.isInstanceOf(IllegalStateException.class)
				.hasMessageContaining("ADMIN_PASSWORD")
				// The rule is named, the password itself never appears in the message.
				.hasMessageNotContaining("weak");

		verify(users, never()).save(any());
	}

	@Test
	void createsTheAdminWithAHashedPasswordAndNormalizedEmail() {
		when(users.findByEmail("admin@example.com")).thenReturn(Optional.empty());
		when(encoder.encode(STRONG)).thenReturn("hashed");

		bootstrap("  Admin@Example.com ", STRONG).run(null);

		ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
		verify(users).save(saved.capture());
		assertThat(saved.getValue().getEmail()).isEqualTo("admin@example.com");
		assertThat(saved.getValue().getRole()).isEqualTo("ADMIN");
		assertThat(saved.getValue().getPasswordHash()).isEqualTo("hashed");
		assertThat(saved.getValue().isTwoFactorEnabled()).isFalse();
	}

	@Test
	void promotesAnExistingUserWithoutTouchingThePassword() {
		User existing = new User();
		existing.setEmail("admin@example.com");
		existing.setRole("USER");
		existing.setPasswordHash("their-own-hash");
		when(users.findByEmail("admin@example.com")).thenReturn(Optional.of(existing));

		bootstrap("admin@example.com", STRONG).run(null);

		verify(users).save(existing);
		assertThat(existing.getRole()).isEqualTo("ADMIN");
		assertThat(existing.getPasswordHash()).isEqualTo("their-own-hash");
		verify(encoder, never()).encode(any());
	}

	@Test
	void leavesAnExistingAdminAlone() {
		User admin = new User();
		admin.setRole("ADMIN");
		when(users.findByEmail("admin@example.com")).thenReturn(Optional.of(admin));

		bootstrap("admin@example.com", STRONG).run(null);

		verify(users, never()).save(any());
	}
}
