import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { MovieSummary } from '../../core/movie/movie.models';
import { Watchlist } from './watchlist';

const QUIET: MovieSummary = {
  id: 'movie-050',
  title: 'A Quiet Place',
  releaseYear: 2018,
  genres: ['Horror', 'Thriller'],
  averageRating: 4.2,
  ratingCount: 10,
};
const MATRIX: MovieSummary = {
  id: 'movie-001',
  title: 'The Matrix',
  releaseYear: 1999,
  genres: ['Science Fiction'],
  averageRating: null,
  ratingCount: 0,
};

describe('Watchlist', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Watchlist],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  async function render(flush: (req: ReturnType<HttpTestingController['expectOne']>) => void) {
    const fixture = TestBed.createComponent(Watchlist);
    const el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    expect(el.textContent).toContain('Loading…');
    flush(backend.expectOne({ method: 'GET', url: '/api/movies/me/watchlist' }));
    await fixture.whenStable();
    return { fixture, el };
  }

  const removeButtons = (el: HTMLElement) => [...el.querySelectorAll<HTMLButtonElement>('.card-actions button.remove')];

  it('lists each movie as a card linking to its details page', async () => {
    const { el } = await render((req) => req.flush([QUIET, MATRIX]));

    const cards = el.querySelectorAll<HTMLAnchorElement>('a.card');
    expect(cards.length).toBe(2);
    expect(cards[0].getAttribute('href')).toBe('/movies/movie-050');
    expect(cards[0].textContent).toContain('A Quiet Place');
    expect(cards[0].textContent).toContain('2018');
    expect(cards[0].textContent).toContain('Horror, Thriller');
    expect(cards[0].textContent).toContain('4.2');
    expect(cards[1].textContent).toContain('Not rated yet');
    expect(removeButtons(el).map((b) => b.textContent?.trim())).toEqual(['Remove', 'Remove']);
    expect(removeButtons(el)[0].querySelector('app-icon svg')).not.toBeNull();
    expect(el.querySelectorAll('.card-actions button.share').length).toBe(2);
    expect(el.querySelector('a.card button')).toBeNull();
  });

  it('removes a movie from the list after the 204', async () => {
    const { fixture, el } = await render((req) => req.flush([QUIET, MATRIX]));

    removeButtons(el)[0].click();
    await fixture.whenStable();
    // Still listed and locked until the server answers; a second click sends nothing.
    expect(el.querySelectorAll('a.card').length).toBe(2);
    expect(removeButtons(el)[0].disabled).toBe(true);
    expect(removeButtons(el)[0].textContent?.trim()).toBe('Removing…');
    removeButtons(el)[0].click();

    const req = backend.expectOne('/api/movies/me/watchlist/movie-050');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();

    const cards = el.querySelectorAll('a.card');
    expect(cards.length).toBe(1);
    expect(cards[0].textContent).toContain('The Matrix');
  });

  it('shows the empty state once the last movie is removed', async () => {
    const { fixture, el } = await render((req) => req.flush([QUIET]));

    removeButtons(el)[0].click();
    backend.expectOne('/api/movies/me/watchlist/movie-050').flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();

    expect(el.textContent).toContain('Your watchlist is empty.');
  });

  it('keeps the movie and shows the error on its card when the remove fails', async () => {
    const { fixture, el } = await render((req) => req.flush([QUIET, MATRIX]));

    removeButtons(el)[1].click();
    backend
      .expectOne('/api/movies/me/watchlist/movie-001')
      .flush(
        { status: 404, title: 'Movie Not Found', detail: 'Movie not found with id: movie-001' },
        { status: 404, statusText: 'Not Found' },
      );
    await fixture.whenStable();

    const items = el.querySelectorAll('li');
    expect(items.length).toBe(2);
    expect(items[1].querySelector('[role="alert"]')?.textContent).toContain('Movie not found with id: movie-001');
    expect(items[0].querySelector('[role="alert"]')).toBeNull();
    expect(removeButtons(el)[1].disabled).toBe(false);
  });

  it('shows an empty state with a link home', async () => {
    const { el } = await render((req) => req.flush([]));

    expect(el.textContent).toContain('Your watchlist is empty.');
    expect(el.querySelector('app-state .actions a')?.getAttribute('href')).toBe('/');
    expect(el.querySelector('.grid')).toBeNull();
  });

  it('shows a load error through the ProblemDetail message', async () => {
    const { el } = await render((req) =>
      req.flush(
        { status: 503, title: 'Service Unavailable', detail: 'service unavailable, try again later' },
        { status: 503, statusText: 'Service Unavailable' },
      ),
    );

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('service unavailable, try again later');
    expect(el.querySelector('.grid')).toBeNull();
  });

  it('uses the fallback message when the error is not a ProblemDetail', async () => {
    const { el } = await render((req) => req.flush(null, { status: 500, statusText: 'Server Error' }));

    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Could not load your watchlist.');
  });
});
