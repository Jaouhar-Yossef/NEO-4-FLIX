// Fills posterUrl in scripts/neo4j/03-demo-data.cypher from TMDB (run once by a developer,
// then commit the .cypher file). The app itself never calls TMDB: it only loads the images.
//
// Usage (Git Bash, from the repo root):
//   set -a; source ./.env; set +a
//   node scripts/tmdb/fetch-posters.mjs
//
// Needs TMDB_API_TOKEN = the TMDB "API Read Access Token" (themoviedb.org > Settings > API).
// Sent as a Bearer header, never in the URL, never printed.
// No dependencies: Node 18+ built-in fetch.

import { readFileSync, writeFileSync } from 'node:fs';

const FILE = new URL('../neo4j/03-demo-data.cypher', import.meta.url);
const IMAGE_BASE = 'https://image.tmdb.org/t/p/w342'; // 342px wide: enough for cards and details
// TMDB poster paths look like "/abc123.jpg". Anything else is refused, so nothing unexpected
// ends up inside the Cypher string literal.
const POSTER_PATH = /^\/[A-Za-z0-9_-]+\.(jpg|png)$/;
// One movie row: {id: 'movie-001', title: "The Matrix", year: 1999, genres: [...]}
// with an optional ", posterUrl: '...'" already there (the script can run again).
const ROW = /\{id: '(movie-\d+)', title: "([^"]+)", year: (\d{4}), genres: (\[[^\]]*\])(?:, posterUrl: '[^']*')?\}/g;

const text = readFileSync(FILE, 'utf8');
const rows = [...text.matchAll(ROW)];
console.log(`Found ${rows.length} movies in 03-demo-data.cypher`);

const token = process.env.TMDB_API_TOKEN;
if (!token) {
  console.error('TMDB_API_TOKEN is not set: load .env first (see the usage at the top).');
  process.exit(1);
}

async function findPosterPath(title, year) {
  const url = new URL('https://api.themoviedb.org/3/search/movie');
  url.searchParams.set('query', title);
  url.searchParams.set('year', String(year));
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`TMDB answered ${res.status} for "${title}"`);
  const { results = [] } = await res.json();
  // Same title and year first, then the first result with a poster.
  const exact = results.find(
    (r) => r.poster_path && r.title?.toLowerCase() === title.toLowerCase() && r.release_date?.startsWith(String(year)),
  );
  return (exact ?? results.find((r) => r.poster_path))?.poster_path ?? null;
}

const posters = new Map();
const missing = [];
for (const [, id, title, year] of rows) {
  const path = await findPosterPath(title, Number(year));
  if (path && POSTER_PATH.test(path)) {
    posters.set(id, IMAGE_BASE + path);
  } else {
    missing.push(`${id} ${title} (${year})`);
  }
}

const updated = text.replace(ROW, (row, id, title, year, genres) => {
  const poster = posters.get(id);
  // No poster found: the row stays without posterUrl and the UI draws a generated poster.
  return poster
    ? `{id: '${id}', title: "${title}", year: ${year}, genres: ${genres}, posterUrl: '${poster}'}`
    : `{id: '${id}', title: "${title}", year: ${year}, genres: ${genres}}`;
});
writeFileSync(FILE, updated);

console.log(`Posters found: ${posters.size}/${rows.length}`);
if (missing.length) console.log(`No poster (generated poster in the UI):\n  ${missing.join('\n  ')}`);
