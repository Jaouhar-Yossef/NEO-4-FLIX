import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { WatchlistApi } from './watchlist.api';
import { MovieSummary } from './movie.models';

const MOVIES: MovieSummary[] = [
  {
    id: 'movie-050',
    title: 'A Quiet Place',
    releaseYear: 2018,
    genres: ['Horror', 'Thriller'],
    averageRating: 4.2,
    ratingCount: 10,
  },
];

describe('WatchlistApi', () => {
  let api: WatchlistApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(WatchlistApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('getWatchlist gets the movie list', () => {
    let result: MovieSummary[] | undefined;
    api.getWatchlist().subscribe((m) => (result = m));

    const req = backend.expectOne('/api/movies/me/watchlist');
    expect(req.request.method).toBe('GET');
    req.flush(MOVIES);

    expect(result).toEqual(MOVIES);
  });

  it('add posts to the encoded movie id with no body', () => {
    let done = false;
    api.add('movie 050/x').subscribe(() => (done = true));

    const req = backend.expectOne('/api/movies/me/watchlist/movie%20050%2Fx');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toBeNull();
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(done).toBe(true);
  });

  it('remove deletes the encoded movie id', () => {
    let done = false;
    api.remove('movie-050').subscribe(() => (done = true));

    const req = backend.expectOne('/api/movies/me/watchlist/movie-050');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(done).toBe(true);
  });

  it('add passes a 404 ProblemDetail through', () => {
    let status = 0;
    api.add('missing').subscribe({ error: (err) => (status = err.status) });

    backend
      .expectOne('/api/movies/me/watchlist/missing')
      .flush(
        { status: 404, title: 'Movie Not Found', detail: 'Movie not found with id: missing' },
        { status: 404, statusText: 'Not Found' },
      );

    expect(status).toBe(404);
  });

  it('getWatchlist passes an error through', () => {
    let status = 0;
    api.getWatchlist().subscribe({ error: (err) => (status = err.status) });

    backend
      .expectOne('/api/movies/me/watchlist')
      .flush({ status: 500, title: 'Internal Server Error' }, { status: 500, statusText: 'Server Error' });

    expect(status).toBe(500);
  });
});
