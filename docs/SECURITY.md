# Neo4flix — Security Configuration

## 1. Purpose

This document describes the security controls used by Neo4flix, the local development security configuration, and the additional requirements that must be completed before deploying the application to production.

The application uses an Angular frontend served by Nginx, a Spring Cloud API Gateway, Spring Boot microservices, and Neo4j.

## 2. HTTPS and TLS

### Local development

HTTPS is terminated at the frontend Nginx reverse proxy.

- HTTP traffic on port `4200` is redirected (`308`) to HTTPS on port `8443`.
- TLS 1.2 and TLS 1.3 are enabled.
- The certificate is chosen at container start by `frontend/10-local-cert.sh`
  ([ADR 0002](adr/0002-local-https-certificates.md)):
  - if `certs/local/localhost.pem` and `certs/local/localhost-key.pem` exist (for example
    made with `mkcert`), nginx uses them; the folder is mounted read-only;
  - otherwise nginx generates a self-signed certificate for `localhost` (365 days). It lives
    only in the container: never in the repository, the image or the mounted folder.
- With the self-signed fallback the browser shows one warning; the traffic is still
  encrypted.
- The private key must remain private and must never be committed to Git. The `certs/`
  directory is git-ignored.

### Why the local certificate is not publicly "valid"

A browser trusts a certificate only if a trusted Certificate Authority signed it. Public CAs,
Let's Encrypt included, do not issue certificates for `localhost`: nobody uniquely owns that
name, so nobody can prove control of it
([Let's Encrypt: certificates for localhost](https://letsencrypt.org/docs/certificates-for-localhost/)).
Let's Encrypt needs a public domain name that points to the server.

So, locally, there are two options:

- `mkcert`: a local CA installed in the developer's machine trust store; no warning, but
  only on that machine.
- The self-signed fallback: works everywhere with only Docker, with one browser warning.

What can be shown on any machine: HTTPS with TLS 1.2/1.3, HTTP redirected to HTTPS, HSTS and
the other security headers, and the certificate details in the browser.

Production steps, with a real domain (not set up in this project):

1. Point a public domain (for example `neo4flix.example.com`) to the server.
2. Get a certificate for it from a public CA, for example Let's Encrypt with an ACME client
   (certbot), which also renews it.
3. Mount the certificate and key into nginx at the same fixed paths, serve on port `443`.
4. Set `FRONTEND_ORIGIN` to `https://<domain>`.

### Production requirements

Local `mkcert` certificates are not suitable for production.

Before production deployment:

1. Obtain certificates from a trusted public Certificate Authority or the organization's approved CA.
2. Configure Nginx with the production certificate and private key.
3. Store private keys securely, outside the application image and source repository.
4. Restrict access to certificate files.
5. Establish a certificate renewal and rotation procedure.
6. Verify the complete certificate chain and hostname.
7. Redirect all public HTTP traffic to HTTPS.

Use the standard HTTPS port `443` in production.

## 3. Nginx Reverse Proxy

Nginx is the public entry point for the application.

Responsibilities:

- Redirect HTTP requests to HTTPS.
- Serve the Angular frontend.
- Forward `/api/` requests to the internal API Gateway.
- Preserve the original API path so that the Gateway can apply its routing rules.
- Add HTTP security headers.
- Rate-limit `/api/auth/` (see section 7).
- Keep backend services inaccessible directly from the public network.

The frontend proxy forwards API requests to:

```text
http://api-gateway:8080
```

The Gateway removes the `/api` prefix before forwarding requests to the appropriate microservice.

### Production requirements

- Expose only the required public Nginx ports.
- Keep the API Gateway and backend services on private container or network segments.
- Do not publish backend service ports directly to the Internet.
- Use a trusted load balancer or reverse proxy if the deployment architecture requires one.
- Configure trusted proxy headers carefully. Do not trust arbitrary client-supplied forwarding headers.

## 4. HTTP Security Headers

The HTTPS Nginx server configures the following security headers:

| Header | Purpose |
|---|---|
| `Strict-Transport-Security` | Forces browsers to use HTTPS |
| `X-Content-Type-Options: nosniff` | Prevents MIME-type sniffing |
| `X-Frame-Options: DENY` | Prevents framing and clickjacking |
| `Referrer-Policy` | Limits referrer information |
| `Permissions-Policy` | Disables unused browser capabilities |
| `Content-Security-Policy` | Restricts resource loading and script execution |

The current Content Security Policy is:

```text
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https://image.tmdb.org;
font-src 'self' data:;
connect-src 'self';
object-src 'none';
base-uri 'self';
frame-ancestors 'none';
form-action 'self'
```

`script-src 'self'`: no inline scripts and no inline event handlers are allowed; the built
app loads only its own script files.

`img-src https://image.tmdb.org`: movie posters come from TMDB's image host, and only from
that host (not `https:` in general). Images cannot run scripts. movie-service also accepts
only `https://` poster URLs, and the app shows a generated poster when an image is blocked.

### Why `style-src` allows `'unsafe-inline'`

Angular adds component styles to the page as `<style>` elements at runtime. A CSP allows
them only with a nonce or `'unsafe-inline'`. A nonce must be a new random value for every
response, written both in the CSP header and in `index.html` (`ngCspNonce`); nginx serves
the app as static files and does not generate one. Angular's guide says: if you cannot
generate nonces, allow inline styles with `'unsafe-inline'`
([Angular: Content security policy](https://angular.dev/best-practices/security#content-security-policy)).

The risk is limited to styles: scripts stay `'self'` only, so injected markup cannot run
JavaScript.

### Production requirements

- Review the Content Security Policy against the actual frontend requirements.
- Avoid adding `unsafe-eval` or broad wildcard sources.
- Remove `unsafe-inline` where possible by using nonces, hashes, or external stylesheets.
- Enable HSTS only when HTTPS is correctly configured for the domain.
- Add `includeSubDomains` only if every relevant subdomain supports HTTPS.
- Avoid enabling HSTS preload without confirming that the domain meets all preload requirements.
- Avoid duplicate or conflicting security headers from Nginx and backend services.

## 5. CORS Configuration

CORS is configured centrally in the API Gateway.

The allowed frontend origin is controlled by:

```text
FRONTEND_ORIGIN
```

Local development default:

```text
https://localhost:8443
```

The current Gateway configuration allows:

- Methods: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`
- Headers: `Authorization`, `Content-Type`
- Preflight caching: 3600 seconds

Credentials are not enabled because the application uses bearer tokens in the `Authorization` header rather than cookie-based authentication.

### Production requirements

Set `FRONTEND_ORIGIN` to the exact trusted production frontend origin.

For example:

```text
FRONTEND_ORIGIN=https://app.example.com
```

Do not use wildcard origins for authenticated application APIs.

Review allowed methods and headers whenever the API changes. Keep CORS configuration as restrictive as the application allows.

## 6. Authentication and JWT

Neo4flix uses JWT-based authentication.

The authentication flow is:

1. The user submits credentials to `POST /api/auth/login`.
2. The User Service verifies the credentials.
3. If 2FA is disabled, the service returns an access token.
4. If 2FA is enabled, the service returns a temporary 2FA token instead.
5. The user submits the temporary token and TOTP code to `POST /api/auth/2fa/verify`.
6. After successful verification, the service returns an access token.

The API Gateway validates access tokens before forwarding protected requests.

The Gateway also removes incoming `X-User-*` headers and sets trusted user identity headers from validated JWT claims.

### Token security

- JWT signing secrets must be supplied through `JWT_SECRET`.
- Never commit JWT secrets to source control.
- Never log access tokens, temporary tokens, passwords, or authorization headers.
- Use an appropriately strong randomly generated signing secret.
- Define and enforce token expiration.
- Use separate token types for access tokens and temporary 2FA tokens.
- Validate token signature, expiration, and expected token type.
- Establish a secure secret rotation procedure.

### Production requirements

Store JWT secrets in a secrets manager or an approved secret injection mechanism.

Do not use development or test secrets in production.

## 7. Two-Factor Authentication (2FA)

Neo4flix implements time-based one-time password authentication (TOTP).

The relevant endpoints are:

| Endpoint | Purpose |
|---|---|
| `POST /api/auth/2fa/setup` | Generates a TOTP secret and returns an `otpauth://` URI |
| `POST /api/auth/2fa/enable` | Enables 2FA after validating a six-digit code |
| `POST /api/auth/2fa/verify` | Verifies the temporary login token and TOTP code |

The setup and enable endpoints require an authenticated access token.

The verification endpoint is public at the HTTP security layer because it uses the temporary 2FA token included in its request body.

2FA is enabled only after the user proves possession of the authenticator by submitting a valid TOTP code.

### Rate limit on `/api/auth/` (brute force)

nginx limits every request under `/api/auth/` (login, register, 2FA verify, setup, enable)
to **1 request per second per client IP, with a burst of 5** (`limit_req`). A normal login
needs 2–3 requests and fits in the burst. Beyond the limit nginx answers `429 Too Many
Requests` itself, as a ProblemDetail (`application/problem+json`), and the request never
reaches the gateway.

The limit is per IP address, not per account: it slows password and TOTP guessing from one
client, but there is no account lockout.

### Production requirements

- Protect TOTP secrets at rest using encryption with keys stored separately from the database.
- Never expose TOTP secrets in application logs or API responses other than the initial setup response.
- Protect the initial `otpauth://` URI as a sensitive credential.
- Review the per-IP rate limit behind a load balancer (the client IP must come from a trusted proxy header); consider a per-account limit or lockout.
- Consider account recovery and secure 2FA reset procedures.
- Provide recovery codes if required by the product.
- Test enrollment, activation, login challenge, invalid codes, and recovery flows before production release.

## 8. Frontend Token Storage

The Angular frontend stores the access token in `sessionStorage` and sends it through the `Authorization: Bearer` header.

No authentication cookies are currently used.

Consequently, cookie attributes such as `Secure`, `HttpOnly`, and `SameSite` do not apply to the current token storage implementation.

### Security considerations

`sessionStorage` is accessible to JavaScript executing in the application origin. Therefore, an XSS vulnerability could expose the token.

Production requirements:

- Prevent XSS through strict input handling and a reviewed Content Security Policy.
- Avoid unsafe DOM manipulation.
- Never store passwords or TOTP secrets in browser storage.
- Keep tokens short-lived.
- Clear authentication state on logout.
- Evaluate an HttpOnly, Secure, SameSite cookie-based session architecture if stronger protection against JavaScript token theft is required.

If cookie-based authentication is introduced, review CSRF protections and cookie configuration before enabling it.

## 9. Secrets and Configuration Management

Sensitive values must not be committed to Git.

Examples include:

- `JWT_SECRET`
- Database credentials
- Neo4j credentials
- TLS private keys
- Third-party API credentials
- Encryption keys

### Production requirements

- Use a dedicated secrets manager or secure secret injection mechanism.
- Avoid hardcoding secrets in Dockerfiles, Compose files, source code, or CI configuration.
- Restrict secret access to the services that need them.
- Rotate secrets when they are exposed or when required by policy.
- Use separate credentials and secrets for development, testing, and production.
- Ensure secret values are excluded from logs and diagnostic output.

## 10. Docker and Network Security

The intended architecture exposes the frontend Nginx reverse proxy as the public application entry point.

Backend services communicate through internal Docker networks.

Only nginx publishes ports. Neo4j is published on `127.0.0.1` only (for the Neo4j Browser on
the local machine); the gateway and the services have no published port.

### Production requirements

- Keep backend services on private networks.
- Do not expose internal service ports to public interfaces.
- Restrict database access to authorized application services.
- Use strong database credentials.
- Run containers with only the privileges they require.
- Use trusted, maintained base images.
- Scan container images and dependencies for known vulnerabilities.
- Keep Docker and host operating systems updated.
- Configure resource limits and container health checks.
- Back up databases securely and test restoration procedures.

## 11. Logging, Monitoring, and Incident Response

Production environments should monitor:

- Authentication failures.
- Repeated invalid TOTP attempts.
- Unexpected authorization failures.
- Gateway errors and unavailable services.
- Suspicious traffic and request patterns.
- TLS certificate expiration.
- Database availability and backup status.

Logs must not contain:

- Passwords.
- JWTs or temporary authentication tokens.
- TOTP secrets or setup URIs.
- Private keys.
- Sensitive authorization headers.

Establish an incident response process for compromised credentials, exposed secrets, and security vulnerabilities.

## 12. Production Deployment Checklist

Before deploying Neo4flix to production, verify the following:

- [ ] Trusted CA-issued TLS certificates are installed.
- [ ] HTTP redirects to HTTPS.
- [ ] TLS configuration is reviewed.
- [ ] Security headers are verified without duplicate or conflicting values.
- [ ] Content Security Policy is reviewed and tested.
- [ ] `FRONTEND_ORIGIN` contains only the trusted production origin.
- [ ] CORS behavior is tested for allowed and rejected origins.
- [ ] JWT secrets are strong and stored securely.
- [ ] Access-token expiration and validation are verified.
- [ ] 2FA enrollment and login verification are tested end to end.
- [ ] TOTP secrets are protected at rest.
- [ ] Authentication endpoints have appropriate rate limits.
- [ ] Backend and database ports are not publicly exposed.
- [ ] Database credentials are stored securely.
- [ ] Container images and dependencies are scanned.
- [ ] Logs do not expose credentials or tokens.
- [ ] Database backups and restoration procedures are tested.
- [ ] Certificate and secret rotation procedures are documented.

## 13. Local Development vs Production

The local development environment is intended for development and security testing. It must not be treated as a production deployment.

| Area | Local development | Production |
|---|---|---|
| TLS certificate | Self-signed fallback, or `mkcert` if present | Trusted CA-issued certificate |
| Auth rate limit | nginx, 1 r/s per IP, burst 5 | Reviewed per-IP limit + per-account limit |
| HTTPS endpoint | `https://localhost:8443` | Public HTTPS domain |
| JWT secret | Local environment variable | Managed secret |
| Frontend origin | `https://localhost:8443` | Exact production origin |
| TOTP secret storage | Current application implementation | Encrypt at rest |
| Network exposure | Local development ports | Public proxy only |
| Monitoring | Development logs | Centralized monitoring and alerting |

**Important:** Production deployment must not proceed until the production requirements and deployment checklist above have been reviewed and satisfied.

## 14. Sharing

Sharing a movie is a link to its details page: the share button opens the device's share
sheet, or copies the link. The person who opens it logs in (or registers) and is taken back
to the movie. Nothing about the recipient is sent to or stored by the backend.

user-service also has friends and shares endpoints (`/api/users/me/friends`,
`/api/users/me/shares`, see [api.md](api.md)). They exist and require a valid token like every
other endpoint, but the UI does not use them.
