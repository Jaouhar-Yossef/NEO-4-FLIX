#!/bin/sh
# Fills the fixed certificate paths used by nginx.conf before nginx starts.
# Mounted mkcert pair if present, otherwise a self-signed cert so a fresh clone
# (no certs, no host tools) still starts. Never writes to the mounted folder.
set -e

MOUNTED=/etc/nginx/certs/mounted
CERT=/etc/nginx/certs/localhost.pem
KEY=/etc/nginx/certs/localhost-key.pem
mkdir -p /etc/nginx/certs

# -f rejects the empty directories Docker creates for missing file mounts.
if [ -f "$MOUNTED/localhost.pem" ] && [ -s "$MOUNTED/localhost.pem" ] \
	&& [ -f "$MOUNTED/localhost-key.pem" ] && [ -s "$MOUNTED/localhost-key.pem" ]; then
	cp "$MOUNTED/localhost.pem" "$CERT"
	cp "$MOUNTED/localhost-key.pem" "$KEY"
	echo "$0: using mounted cert"
else
	# Lives only in the container: regenerated each time it is recreated.
	openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
		-subj "/CN=localhost" \
		-addext "subjectAltName=DNS:localhost,IP:127.0.0.1" \
		-keyout "$KEY" -out "$CERT" 2>/dev/null
	echo "$0: generated self-signed cert"
fi
chmod 600 "$KEY"
