package com.neo4flix.userservice.auth;

import java.util.Locale;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import com.neo4flix.userservice.user.User;
import com.neo4flix.userservice.user.UserRepository;

/**
 * Creates the admin account at startup from ADMIN_EMAIL / ADMIN_PASSWORD (.env).
 * - Both empty (the .env.example default): no admin, nothing happens. No password ships with the
 *   repo, so a fresh clone never has a known admin login.
 * - Password set but weak: startup fails. A config mistake must not create a weak admin.
 * - Account exists: only the role is set to ADMIN. The password is never overwritten, so a
 *   changed .env does not silently reset an account in use.
 * The password is hashed like at registration and is never logged.
 */
@Component
public class AdminBootstrap implements ApplicationRunner {

	private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);

	private final UserRepository users;
	private final PasswordEncoder passwordEncoder;
	private final String email;
	private final String password;

	public AdminBootstrap(
			UserRepository users,
			PasswordEncoder passwordEncoder,
			@Value("${app.admin.email:}") String email,
			@Value("${app.admin.password:}") String password) {
		this.users = users;
		this.passwordEncoder = passwordEncoder;
		// Same normalization as registration and login.
		this.email = email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
		this.password = password == null ? "" : password;
	}

	@Override
	public void run(ApplicationArguments args) {
		if (email.isEmpty() || password.isEmpty()) {
			log.info("No admin account configured (ADMIN_EMAIL / ADMIN_PASSWORD empty)");
			return;
		}
		PasswordPolicy.check(password).ifPresent(message -> {
			throw new IllegalStateException("ADMIN_PASSWORD is rejected: " + message);
		});

		users.findByEmail(email).ifPresentOrElse(this::makeAdmin, this::createAdmin);
	}

	private void makeAdmin(User user) {
		if ("ADMIN".equals(user.getRole())) {
			log.info("Admin account {} already exists", email);
			return;
		}
		user.setRole("ADMIN");
		users.save(user);
		log.info("Existing account {} promoted to ADMIN (password unchanged)", email);
	}

	private void createAdmin() {
		User admin = new User();
		admin.setEmail(email);
		admin.setDisplayName("Admin");
		admin.setPasswordHash(passwordEncoder.encode(password));
		admin.setRole("ADMIN");
		admin.setTwoFactorEnabled(false);
		users.save(admin);
		log.info("Admin account {} created", email);
	}
}
