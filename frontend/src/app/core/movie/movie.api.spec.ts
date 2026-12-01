import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { MovieApi } from './movie.api';
import { MovieDetails, MoviePage } from './movie.models';

const PAGE: MoviePage = {
  content: [
    {
      id: 'movie-005',
      title: 'Blade Runner',
      releaseYear: 1982,
      genres: ['Science Fiction', 'Thriller'],
      averageRating: null,
      ratingCount: 0,
    },
  ],
  page: 1,
  size: 20,
  totalElements: 50,
};

describe('MovieApi', () => {
  let api: MovieApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(MovieApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('list sends page and size and returns the page', () => {
    let result: MoviePage | undefined;
    api.list({ page: 1, size: 20 }).subscribe((page) => (result = page));

    const req = backend.expectOne((r) => r.url === '/api/movies');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('size')).toBe('20');
    req.flush(PAGE);

    expect(result).toEqual(PAGE);
  });

  it('list sends no filter params when none are set', () => {
    api.list({ page: 0, size: 20 }).subscribe();

    const req = backend.expectOne((r) => r.url === '/api/movies');
    expect(req.request.params.keys().sort()).toEqual(['page', 'size']);
    req.flush(PAGE);
  });

  it('list sends title, genre and year when set', () => {
    api.list({ title: 'blade', genre: 'drama', year: 1982, page: 2, size: 20 }).subscribe();

    const req = backend.expectOne((r) => r.url === '/api/movies');
    expect(req.request.params.get('title')).toBe('blade');
    expect(req.request.params.get('genre')).toBe('drama');
    expect(req.request.params.get('year')).toBe('1982');
    expect(req.request.params.get('page')).toBe('2');
    req.flush(PAGE);
  });

  it('genres gets the genre names', () => {
    let result: string[] | undefined;
    api.genres().subscribe((g) => (result = g));

    const req = backend.expectOne('/api/movies/genres');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.keys()).toEqual([]);
    req.flush(['Action', 'Drama']);

    expect(result).toEqual(['Action', 'Drama']);
  });

  it('genres passes an error through', () => {
    let status = 0;
    api.genres().subscribe({ error: (err) => (status = err.status) });

    backend
      .expectOne('/api/movies/genres')
      .flush({ status: 500, title: 'Internal Server Error' }, { status: 500, statusText: 'Server Error' });

    expect(status).toBe(500);
  });

  it('getById gets the movie by its encoded id', () => {
    const details: MovieDetails = { ...PAGE.content[0], myRating: null, inWatchlist: false };
    let result: MovieDetails | undefined;
    api.getById('movie 005/x').subscribe((m) => (result = m));

    const req = backend.expectOne('/api/movies/movie%20005%2Fx');
    expect(req.request.method).toBe('GET');
    req.flush(details);

    expect(result).toEqual(details);
  });

  it('getById passes a 404 through', () => {
    let status = 0;
    api.getById('missing').subscribe({ error: (err) => (status = err.status) });

    backend
      .expectOne('/api/movies/missing')
      .flush(
        { status: 404, title: 'Movie Not Found', detail: 'Movie not found with id: missing' },
        { status: 404, statusText: 'Not Found' },
      );

    expect(status).toBe(404);
  });

  it('list passes a ProblemDetail error through', () => {
    let status = 0;
    api.list({ page: 0, size: 500 }).subscribe({ error: (err) => (status = err.status) });

    backend
      .expectOne((r) => r.url === '/api/movies')
      .flush(
        { status: 400, title: 'Invalid Request', detail: 'Size must be between 1 and 100' },
        { status: 400, statusText: 'Bad Request' },
      );

    expect(status).toBe(400);
  });

  const BODY = { title: 'New Movie', releaseYear: 2024, genres: ['Drama'], posterUrl: null };

  it('create POSTs the body and returns the saved movie', () => {
    let id = '';
    api.create(BODY).subscribe((m) => (id = m.id));

    const req = backend.expectOne('/api/movies');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(BODY);
    req.flush({ id: 'movie-new', ...BODY, genres: [{ id: 'g1', name: 'Drama' }] });

    expect(id).toBe('movie-new');
  });

  it('update PUTs the body to the encoded id', () => {
    let id = '';
    api.update('movie 1', BODY).subscribe((m) => (id = m.id));

    const req = backend.expectOne('/api/movies/movie%201');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(BODY);
    req.flush({ id: 'movie 1', ...BODY, genres: [] });

    expect(id).toBe('movie 1');
  });

  it('remove DELETEs the encoded id and completes on an empty 200', () => {
    let done = false;
    api.remove('movie 1').subscribe({ complete: () => (done = true) });

    const req = backend.expectOne('/api/movies/movie%201');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);

    expect(done).toBe(true);
  });

  it('create passes the gateway 403 through', () => {
    let status = 0;
    api.create(BODY).subscribe({ error: (err) => (status = err.status) });

    backend
      .expectOne('/api/movies')
      .flush({ status: 403, detail: 'admin role required' }, { status: 403, statusText: 'Forbidden' });

    expect(status).toBe(403);
  });
});
