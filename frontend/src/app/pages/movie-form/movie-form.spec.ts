import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { MovieDetails as Movie } from '../../core/movie/movie.models';
import { MovieForm } from './movie-form';

const GENRES = ['Action', 'Drama', 'Science Fiction'];

const POSTER = 'https://image.tmdb.org/t/p/w342/matrix.jpg';

const MOVIE: Movie = {
  id: 'movie-001',
  title: 'The Matrix',
  releaseYear: 1999,
  genres: ['Action', 'Science Fiction'],
  averageRating: null,
  ratingCount: 0,
  myRating: null,
  inWatchlist: false,
  posterUrl: POSTER,
};

describe('MovieForm', () => {
  let backend: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'admin/movies/new', component: MovieForm },
            { path: 'admin/movies/:id/edit', component: MovieForm },
            // Target of the redirect after a save.
            { path: 'movies/:id', children: [] },
          ],
          withComponentInputBinding(),
        ),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => backend.verify());

  const el = () => harness.routeNativeElement as HTMLElement;
  const input = (name: string) => el().querySelector<HTMLInputElement>(`input[formControlName="${name}"]`)!;
  const checkbox = (genre: string) =>
    [...el().querySelectorAll<HTMLLabelElement>('label.check')]
      .find((l) => l.textContent?.trim() === genre)!
      .querySelector('input')!;
  const save = () => el().querySelector<HTMLButtonElement>('button[type="submit"]')!;

  function type(name: string, value: string): void {
    input(name).value = value;
    input(name).dispatchEvent(new Event('input'));
  }

  async function openNew(): Promise<void> {
    await harness.navigateByUrl('/admin/movies/new');
    backend.expectOne('/api/movies/genres').flush(GENRES);
    await harness.fixture.whenStable();
  }

  async function openEdit(): Promise<void> {
    await harness.navigateByUrl('/admin/movies/movie-001/edit');
    backend.expectOne('/api/movies/genres').flush(GENRES);
    backend.expectOne('/api/movies/movie-001').flush(MOVIE);
    await harness.fixture.whenStable();
  }

  it('creates a movie with the trimmed title and checked genres, then opens it', async () => {
    await openNew();
    expect(el().querySelector('h1')?.textContent).toBe('Add movie');

    type('title', '  New Movie  ');
    type('releaseYear', '2024');
    checkbox('Drama').click();
    save().click();
    await harness.fixture.whenStable();

    const req = backend.expectOne('/api/movies');
    expect(req.request.method).toBe('POST');
    // Empty poster field = no poster: sent as null.
    expect(req.request.body).toEqual({ title: 'New Movie', releaseYear: 2024, genres: ['Drama'], posterUrl: null });
    expect(save().disabled).toBe(true);

    req.flush({ id: 'movie-new', title: 'New Movie', releaseYear: 2024, genres: [{ id: 'g', name: 'Drama' }] });
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/movies/movie-new');
  });

  it('edit loads the movie into the form and sends PUT', async () => {
    await openEdit();
    expect(el().querySelector('h1')?.textContent).toBe('Edit movie');
    expect(input('title').value).toBe('The Matrix');
    expect(input('releaseYear').value).toBe('1999');
    expect(checkbox('Action').checked).toBe(true);
    expect(checkbox('Drama').checked).toBe(false);

    checkbox('Action').click();
    type('releaseYear', '2000');
    save().click();
    await harness.fixture.whenStable();

    const req = backend.expectOne('/api/movies/movie-001');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      title: 'The Matrix',
      releaseYear: 2000,
      genres: ['Science Fiction'],
      posterUrl: POSTER,
    });
    req.flush({ id: 'movie-001' });
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/movies/movie-001');
  });

  it('loads the poster URL on edit and sends a new one trimmed', async () => {
    await openEdit();
    expect(input('posterUrl').value).toBe(POSTER);
    expect(el().querySelector('.preview img')?.getAttribute('src')).toBe(POSTER);

    type('posterUrl', '  https://image.tmdb.org/t/p/w342/new.jpg  ');
    save().click();
    await harness.fixture.whenStable();

    const req = backend.expectOne('/api/movies/movie-001');
    expect(req.request.body.posterUrl).toBe('https://image.tmdb.org/t/p/w342/new.jpg');
    req.flush({ id: 'movie-001' });
  });

  it('rejects a poster URL that is not https and sends nothing', async () => {
    await openEdit();

    type('posterUrl', 'http://image.tmdb.org/t/p/w342/a.jpg');
    input('posterUrl').dispatchEvent(new Event('blur'));
    save().click();
    await harness.fixture.whenStable();

    expect(input('posterUrl').getAttribute('aria-invalid')).toBe('true');
    expect(input('posterUrl').getAttribute('aria-describedby')).toBe('poster-help poster-error');
    expect(el().querySelector('#poster-error')?.textContent).toContain('https://');
    // Preview falls back to the generated poster for an invalid URL.
    expect(el().querySelector('.preview img')).toBeNull();
    // backend.verify() in afterEach fails if a PUT was sent.
  });

  it('shows "Movie not found." for an unknown id on edit', async () => {
    await harness.navigateByUrl('/admin/movies/missing/edit');
    backend.expectOne('/api/movies/genres').flush(GENRES);
    backend
      .expectOne('/api/movies/missing')
      .flush({ status: 404, detail: 'Movie not found: missing' }, { status: 404, statusText: 'Not Found' });
    await harness.fixture.whenStable();

    expect(el().querySelector('[role="alert"]')?.textContent).toContain('Movie not found.');
    expect(el().querySelector('form')).toBeNull();
  });

  it('sends nothing and shows field errors when the form is empty', async () => {
    await openNew();

    save().click();
    await harness.fixture.whenStable();

    const text = el().textContent ?? '';
    expect(text).toContain('Enter a title');
    expect(text).toContain('Enter a year from 1888 to 2100.');
    expect(text).toContain('Pick at least one genre.');
    // backend.verify() in afterEach fails if a POST was sent.
  });

  it('rejects a blank title, a year out of range and a decimal year', async () => {
    await openNew();
    checkbox('Drama').click();

    for (const [title, year] of [
      ['   ', '2024'],
      ['Ok', '1887'],
      ['Ok', '2101'],
      ['Ok', '1999.5'],
      ['x'.repeat(201), '2024'],
    ]) {
      type('title', title);
      type('releaseYear', year);
      save().click();
      await harness.fixture.whenStable();
    }
    backend.expectNone('/api/movies');
  });

  it('shows a generic message for a non-ProblemDetail error and unlocks Save', async () => {
    await openNew();
    type('title', 'New Movie');
    type('releaseYear', '2024');
    checkbox('Action').click();
    save().click();
    await harness.fixture.whenStable();

    // Bean Validation errors are Boot's default JSON, not ProblemDetail yet (NEO-30).
    backend
      .expectOne('/api/movies')
      .flush({ status: 400, error: 'Bad Request', path: '/movies' }, { status: 400, statusText: 'Bad Request' });
    await harness.fixture.whenStable();

    expect(el().querySelector('[role="alert"]')?.textContent).toContain(
      'Could not save the movie. Check the fields and try again.',
    );
    expect(save().disabled).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/admin/movies/new');
  });

  it('shows the ProblemDetail detail of a gateway 403', async () => {
    await openNew();
    type('title', 'New Movie');
    type('releaseYear', '2024');
    checkbox('Action').click();
    save().click();
    await harness.fixture.whenStable();

    backend
      .expectOne('/api/movies')
      .flush({ status: 403, detail: 'admin role required' }, { status: 403, statusText: 'Forbidden' });
    await harness.fixture.whenStable();

    expect(el().querySelector('[role="alert"]')?.textContent).toContain('admin role required');
  });
});
