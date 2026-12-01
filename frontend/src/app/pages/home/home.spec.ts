import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { MoviePage } from '../../core/movie/movie.models';
import { Home } from './home';

function moviePage(page: number, totalElements = 50): MoviePage {
  return {
    content: [
      {
        id: 'movie-001',
        title: 'The Matrix',
        releaseYear: 1999,
        genres: ['Action', 'Science Fiction'],
        averageRating: 4.333,
        ratingCount: 3,
      },
      {
        id: 'movie-006',
        title: 'Alien',
        releaseYear: 1979,
        genres: ['Horror'],
        averageRating: null,
        ratingCount: 0,
      },
    ],
    page,
    size: 20,
    totalElements,
  };
}

const GENRES_URL = '/api/movies/genres';
const GENRES = ['Action', 'Drama', 'Science Fiction'];

describe('Home', () => {
  let backend: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '', component: Home }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => backend.verify());

  /** Opens the url, answers the genre list and the movie request; returns the page index sent. */
  async function open(url: string, body: MoviePage): Promise<string | null> {
    await harness.navigateByUrl(url);
    // Only the first open creates the page and asks for genres; a query change reuses it.
    backend.match(GENRES_URL).forEach((r) => r.flush(GENRES));
    const req = backend.expectOne((r) => r.url === '/api/movies');
    req.flush(body);
    await harness.fixture.whenStable();
    return req.request.params.get('page');
  }

  const el = () => harness.routeNativeElement as HTMLElement;

  it('renders one card per movie, linking to its details page', async () => {
    await open('/', moviePage(0));

    const cards = el().querySelectorAll<HTMLAnchorElement>('a.card');
    expect(cards.length).toBe(2);
    expect(cards[0].getAttribute('href')).toBe('/movies/movie-001');
    expect(cards[0].textContent).toContain('The Matrix');
    expect(cards[0].textContent).toContain('1999');
    expect(cards[0].textContent).toContain('Action, Science Fiction');
    expect(cards[0].textContent).toContain('4.3');
    expect(cards[0].textContent).toContain('3 ratings');
    expect(cards[1].textContent).toContain('Not rated');
  });

  it('has a Share button with an icon on each card, outside the card link', async () => {
    await open('/', moviePage(0));

    const shares = [...el().querySelectorAll<HTMLButtonElement>('.card-actions button.share')];
    expect(shares.length).toBe(2);
    expect(shares[0].getAttribute('aria-label')).toBe('Share The Matrix');
    expect(shares[0].querySelector('app-icon svg')).not.toBeNull();
    expect(el().querySelector('a.card button')).toBeNull();
  });

  it('passes the current page to the details link, so its back link can return here', async () => {
    await open('/?page=2', moviePage(1));

    const card = el().querySelector<HTMLAnchorElement>('a.card');
    expect(card?.getAttribute('href')).toBe('/movies/movie-001?page=2');
  });

  it('reads ?page= as 1-based and asks the API for the 0-based page', async () => {
    expect(await open('/?page=2', moviePage(1))).toBe('1');
    expect(el().textContent).toContain('Page 2 of 3');
  });

  it('falls back to page 1 for an invalid ?page=', async () => {
    expect(await open('/?page=abc', moviePage(0))).toBe('0');
  });

  it('caps a huge ?page= so the API never overflows', async () => {
    expect(await open('/?page=999999999', moviePage(9999))).toBe('9999');
  });

  it('shows previous and next links in the middle pages', async () => {
    await open('/?page=2', moviePage(1));

    const links = [...el().querySelectorAll<HTMLAnchorElement>('.pager a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/?page=1', '/?page=3']);
  });

  it('disables previous on the first page and next on the last', async () => {
    await open('/', moviePage(0));
    expect(el().querySelector('.pager [aria-disabled="true"]')?.textContent).toContain('Previous');

    await open('/?page=3', moviePage(2));
    expect(el().querySelector('.pager [aria-disabled="true"]')?.textContent).toContain('Next');
  });

  it('loads the next page when next is clicked', async () => {
    await open('/', moviePage(0));

    el().querySelector<HTMLAnchorElement>('.pager a')!.click();
    await harness.fixture.whenStable();

    const req = backend.expectOne((r) => r.url === '/api/movies');
    expect(req.request.params.get('page')).toBe('1');
    req.flush(moviePage(1));
  });

  it('shows the empty state when there are no movies', async () => {
    await open('/', { content: [], page: 0, size: 20, totalElements: 0 });
    expect(el().textContent).toContain('No movies yet.');
    expect(el().querySelector('.pager')).toBeNull();
  });

  it('offers the first page when the page is past the end', async () => {
    await open('/?page=9', { content: [], page: 8, size: 20, totalElements: 50 });
    expect(el().textContent).toContain('This page is empty.');
  });

  it('shows the ProblemDetail message on error', async () => {
    await harness.navigateByUrl('/');
    backend.expectOne(GENRES_URL).flush(GENRES);
    backend
      .expectOne((r) => r.url === '/api/movies')
      .flush(
        { status: 400, title: 'Invalid Request', detail: 'Size must be between 1 and 100' },
        { status: 400, statusText: 'Bad Request' },
      );
    await harness.fixture.whenStable();

    expect(el().querySelector('[role="alert"]')?.textContent).toContain(
      'Size must be between 1 and 100',
    );
    expect(el().querySelector('.grid')).toBeNull();
  });

  describe('search', () => {
    const url = () => TestBed.inject(Router).url;
    const input = (name: string) =>
      el().querySelector<HTMLInputElement>(`input[formcontrolname="${name}"]`)!;
    const genreSelect = () => el().querySelector<HTMLSelectElement>('select[formcontrolname="genre"]')!;

    function type(name: string, value: string): void {
      input(name).value = value;
      input(name).dispatchEvent(new Event('input'));
    }

    /** Picking a genre searches right away, like a submit. */
    async function pickGenre(value: string): Promise<void> {
      genreSelect().value = value;
      genreSelect().dispatchEvent(new Event('change'));
      await harness.fixture.whenStable();
    }

    async function submit(): Promise<void> {
      el().querySelector('form')!.dispatchEvent(new Event('submit'));
      await harness.fixture.whenStable();
    }

    it('writes the filters to the URL and goes back to page 1', async () => {
      await open('/?page=3', moviePage(2));

      type('title', ' matrix ');
      type('year', '1999');
      await pickGenre('Drama');

      expect(url()).toBe('/?title=matrix&genre=Drama&year=1999');
      const req = backend.expectOne((r) => r.url === '/api/movies');
      expect(req.request.params.get('title')).toBe('matrix');
      expect(req.request.params.get('genre')).toBe('Drama');
      expect(req.request.params.get('year')).toBe('1999');
      expect(req.request.params.get('page')).toBe('0');
      req.flush(moviePage(0));
    });

    it('fills the form from the URL on load (reload or shared link)', async () => {
      expect(await open('/?title=blade&genre=Drama&year=1982&page=2', moviePage(1))).toBe('1');

      expect(input('title').value).toBe('blade');
      expect(genreSelect().value).toBe('Drama');
      expect(input('year').value).toBe('1982');
    });

    it('keeps the filters in the pager and the details links', async () => {
      await open('/?genre=Drama&page=2', moviePage(1));

      const pager = [...el().querySelectorAll<HTMLAnchorElement>('.pager a')];
      expect(pager.map((a) => a.getAttribute('href'))).toEqual([
        '/?genre=Drama&page=1',
        '/?genre=Drama&page=3',
      ]);
      expect(el().querySelector('a.card')?.getAttribute('href')).toBe(
        '/movies/movie-001?genre=Drama&page=2',
      );
    });

    const options = () => [...genreSelect().options].map((o) => o.text.trim());

    it('lists "All genres" first, then the genre list', async () => {
      await open('/', moviePage(0));

      expect(options()).toEqual(['All genres', ...GENRES]);
      expect(genreSelect().value).toBe('');
      expect(el().querySelector('label select')).toBe(genreSelect());
    });

    it('keeps a ?genre= that is not in the list as a selected option, and still filters', async () => {
      expect(await open('/?genre=drama', moviePage(0))).toBe('0');

      expect(options()).toEqual(['All genres', 'drama', ...GENRES]);
      expect(genreSelect().value).toBe('drama');
    });

    it('sends an unknown ?genre= to the API', async () => {
      await harness.navigateByUrl('/?genre=Westerns');
      backend.expectOne(GENRES_URL).flush(GENRES);
      const req = backend.expectOne((r) => r.url === '/api/movies');
      expect(req.request.params.get('genre')).toBe('Westerns');
      req.flush(moviePage(0));
    });

    it('"All genres" removes the genre from the URL and goes back to page 1', async () => {
      await open('/?title=blade&genre=Drama&page=3', moviePage(2));

      await pickGenre('');

      expect(url()).toBe('/?title=blade');
      const req = backend.expectOne((r) => r.url === '/api/movies');
      expect(req.request.params.has('genre')).toBe(false);
      expect(req.request.params.get('page')).toBe('0');
      req.flush(moviePage(0));
    });

    it('loads the genre list once per visit, not on each search', async () => {
      await open('/', moviePage(0));

      await pickGenre('Action');
      backend.expectOne((r) => r.url === '/api/movies').flush(moviePage(0));

      backend.expectNone(GENRES_URL);
    });

    it('still loads the movies when the genre list fails, keeping the URL genre', async () => {
      await harness.navigateByUrl('/?genre=Drama');
      backend
        .expectOne(GENRES_URL)
        .flush({ status: 500, title: 'Internal Server Error' }, { status: 500, statusText: 'Server Error' });
      const req = backend.expectOne((r) => r.url === '/api/movies');
      expect(req.request.params.get('genre')).toBe('Drama');
      req.flush(moviePage(0));
      await harness.fixture.whenStable();

      expect(el().querySelectorAll('a.card').length).toBe(2);
      expect(el().querySelector('[role="status"]')?.textContent).toContain('Could not load the genre list');
      expect(options()).toEqual(['All genres', 'Drama']);
      expect(genreSelect().value).toBe('Drama');
    });

    it('blocks a typed year that is not 4 digits', async () => {
      await open('/', moviePage(0));

      type('year', '99');
      await submit();

      expect(url()).toBe('/');
      backend.expectNone((r) => r.url === '/api/movies');
      expect(el().querySelector('[role="alert"]')?.textContent).toContain('Enter a 4-digit year');
    });

    it('never sends an invalid year from the URL', async () => {
      await harness.navigateByUrl('/?year=abc');
      backend.expectOne(GENRES_URL).flush(GENRES);
      await harness.fixture.whenStable();

      backend.expectNone((r) => r.url === '/api/movies');
      expect(el().querySelector('[role="alert"]')?.textContent).toContain('Enter a 4-digit year');
    });

    it('shows "No movies match" and clears all filters', async () => {
      await open('/?title=zzz&page=2', { content: [], page: 1, size: 20, totalElements: 0 });
      expect(el().textContent).toContain('No movies match.');

      // The Clear button is the empty state's action (app-state projects it after the message).
      el().querySelector<HTMLButtonElement>('app-state .actions .link')!.click();
      await harness.fixture.whenStable();

      expect(url()).toBe('/');
      const req = backend.expectOne((r) => r.url === '/api/movies');
      expect(req.request.params.keys().sort()).toEqual(['page', 'size']);
      req.flush(moviePage(0));
      await harness.fixture.whenStable();
      expect(input('title').value).toBe('');
    });

    it('shows a backend 400 for a year out of range', async () => {
      await harness.navigateByUrl('/?year=1500');
      backend.expectOne(GENRES_URL).flush(GENRES);
      backend
        .expectOne((r) => r.url === '/api/movies')
        .flush(
          { status: 400, title: 'Invalid Request', detail: 'Year must be between 1888 and 2100' },
          { status: 400, statusText: 'Bad Request' },
        );
      await harness.fixture.whenStable();

      expect(el().querySelector('[role="alert"]')?.textContent).toContain(
        'Year must be between 1888 and 2100',
      );
    });
  });
});
