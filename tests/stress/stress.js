// NEO-27 stress test: search, movie details, rate, recommendations through the gateway.
// Run (stack up, from the repo root, Git Bash):
//   MSYS_NO_PATHCONV=1 docker run --rm -i -e BASE_URL=https://host.docker.internal:8443/api \
//     grafana/k6:1.0.0 run - < tests/stress/stress.js
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE_URL || 'https://localhost:8443/api';
const VUS = 20;
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const TITLES = ['the', 'star', 'love', 'dark', 'man', ''];

export const options = {
	// Self-signed cert from the fresh-clone fallback.
	insecureSkipTLSVerify: true,
	// Setup logs in slowly (see below), so it needs more than the default 60 s.
	setupTimeout: '120s',
	stages: [
		{ duration: '30s', target: VUS },
		{ duration: '60s', target: VUS },
		{ duration: '15s', target: 0 },
	],
	thresholds: {
		http_req_failed: ['rate<0.01'],
		'http_req_duration{name:search}': ['p(95)<1000'],
		'http_req_duration{name:details}': ['p(95)<1000'],
		'http_req_duration{name:rate}': ['p(95)<1000'],
		'http_req_duration{name:recommendations}': ['p(95)<2000'],
	},
};

// One user and one login per VU. /api/auth/ is limited to 1 r/s per IP (burst 5),
// so the calls are spaced out instead of logging in on every iteration.
export function setup() {
	const run = Date.now();
	const tokens = [];
	for (let i = 1; i <= VUS; i++) {
		const user = { email: `k6-${run}-${i}@example.com`, displayName: `k6 ${i}`, password: 'K6-stress!pass1' };
		http.post(`${BASE}/auth/register`, JSON.stringify(user), { headers: JSON_HEADERS, tags: { name: 'register' } });
		sleep(1.1);
		const res = http.post(`${BASE}/auth/login`, JSON.stringify({ email: user.email, password: user.password }),
			{ headers: JSON_HEADERS, tags: { name: 'login' } });
		check(res, { 'login 200': (r) => r.status === 200 });
		tokens.push(res.json('token'));
		sleep(1.1);
	}
	return { tokens };
}

export default function (data) {
	const auth = { headers: { Authorization: `Bearer ${data.tokens[(__VU - 1) % data.tokens.length]}`, ...JSON_HEADERS } };
	const title = TITLES[Math.floor(Math.random() * TITLES.length)];
	const movieId = `movie-${String(1 + Math.floor(Math.random() * 50)).padStart(3, '0')}`;
	const rating = 1 + Math.floor(Math.random() * 5);

	let res = http.get(`${BASE}/movies?title=${title}&size=20`, { ...auth, tags: { name: 'search' } });
	check(res, { 'search 200': (r) => r.status === 200 });

	res = http.get(`${BASE}/movies/${movieId}`, { ...auth, tags: { name: 'details' } });
	check(res, { 'details 200': (r) => r.status === 200 });

	// Update the rating; create it if this user has not rated the movie yet.
	// The expected 404 is not counted as a failure.
	res = http.put(`${BASE}/ratings/${movieId}`, JSON.stringify({ rating }),
		{ ...auth, tags: { name: 'rate' }, responseCallback: http.expectedStatuses(200, 404) });
	if (res.status === 404) {
		res = http.post(`${BASE}/ratings`, JSON.stringify({ movieId, rating }), { ...auth, tags: { name: 'rate' } });
	}
	check(res, { 'rate 2xx': (r) => r.status === 200 || r.status === 201 });

	res = http.get(`${BASE}/recommendations?size=10`, { ...auth, tags: { name: 'recommendations' } });
	check(res, { 'recommendations 200': (r) => r.status === 200 });

	sleep(1);
}
