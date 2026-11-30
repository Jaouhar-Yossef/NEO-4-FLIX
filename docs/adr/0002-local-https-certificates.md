# ADR 0002: Local HTTPS certificates, self-signed fallback

- Status: proposed (needs Youssef's sign-off)
- Date: 2026-11-30

## Context

Since #40, nginx (frontend) serves the app over HTTPS on `https://localhost:8443`. The
certificate came from mkcert, in `certs/local/` (git-ignored), mounted into nginx file by
file.

On a fresh clone those files do not exist. Docker then created empty directories with their
names, nginx could not load a certificate, the frontend never became healthy and
`docker compose up --wait` failed. Audit machines only have Docker: no mkcert, no installs.

## Decision

1. `certs/local/` is mounted as a read-only folder at `/etc/nginx/certs/mounted`. If the
   folder is missing, Docker creates it empty.
2. At container start, `frontend/10-local-cert.sh` (in `/docker-entrypoint.d/`) fills the
   fixed paths used by `nginx.conf`:
   - both `localhost.pem` and `localhost-key.pem` mounted as real files: copy them
     (log: `using mounted cert`);
   - otherwise: generate a self-signed certificate for `localhost`
     (SAN `DNS:localhost, IP:127.0.0.1`, 365 days) with openssl
     (log: `generated self-signed cert`).
   The generated certificate lives only in the container: never in the repo, the image or
   the mounted folder. It is regenerated when the container is recreated.
3. Development: mkcert, trusted on the developer's machine (no browser warning).
4. Production: a real domain with a certificate from a public CA (e.g. Let's Encrypt),
   mounted the same way. Not set up in this project.

## Consequences

- A fresh clone starts with only Docker: `cp .env.example .env` and
  `docker compose up -d --build --wait`.
- On the fallback, the browser shows one certificate warning ("not trusted"). The connection
  is still encrypted with TLS 1.2 / 1.3.
- A "valid" (trusted) certificate needs either mkcert on the machine or a real domain. A
  public CA does not issue certificates for `localhost`.
- The old broken state (empty `localhost.pem/` directories in `certs/local/`) no longer
  blocks startup: it falls back to self-signed. Delete the directories to use mkcert again.
- The image installs `openssl` (Alpine package, `~3.5`).
- `*.sh` files are forced to LF (`.gitattributes`): a CRLF checkout on Windows would break
  the script.
