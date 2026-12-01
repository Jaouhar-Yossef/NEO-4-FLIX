import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { RecommendationPage } from '../../core/recommendation/recommendation.models';
import { Recommendations } from './recommendations';

function recommendationPage(over: Partial<RecommendationPage> = {}): RecommendationPage {
  return {
    content: [
      {
        id: 'movie-004',
        title: 'Interstellar',
        releaseYear: 2014,
        genres: ['Drama', 'Science Fiction'],
        averageRating: 4.111,
        ratingCount: 9,
        relevanceScore: 4.6,
        similarUsersCount: 8,
      },
      {
        id: 'movie-008',
        title: 'Dune',
        releaseYear: 2021,
        genres: ['Science Fiction'],
        averageRating: null,
        ratingCount: 0,
        relevanceScore: 4.5,
        similarUsersCount: 4,
      },
    ],
    page: 0,
    size: 20,
    totalElements: 2,
    totalPages: 1,
    personalized: true,
    ...over,
  };
}

const EMPTY = recommendationPage({ content: [], totalElements: 0, totalPages: 0 });

const GENRES_URL = '/api/movies/genres';
const GENRES = ['Action', 'Drama', 'Science Fiction'];

describe('Recommendations', () => {
  let backend: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'recommendations', component: Recommendations }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => backend.verify());

  const el = () => harness.routeNativeElement as HTMLElement;
  const isRecommendations = (r: { url: string }) => r.url === '/api/recommendations';

  const genreSelect = () => el().querySelector<HTMLSelectElement>('select[formControlName="genre"]')!;

  /** Opens the url, answers the genre list and the request, and returns its params. */
  async function open(url: string, body: RecommendationPage) {
    await harness.navigateByUrl(url);
    backend.expectOne(GENRES_URL).flush(GENRES);
    const req = backend.expectOne(isRecommendations);
    req.flush(body);
    await harness.fixture.whenStable();
    return req.request.params;
  }

  /** Picking a genre applies the filters right away, like a submit. */
  async function pickGenre(value: string): Promise<void> {
    genreSelect().value = value;
    genreSelect().dispatchEvent(new Event('change'));
    await harness.fixture.whenStable();
  }

  function type(name: 'year', value: string): void {
    const input = el().querySelector<HTMLInputElement>(`input[formControlName="${name}"]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  }

  async function submit(): Promise<void> {
    el().querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await harness.fixture.whenStable();
  }

  it('renders one card per recommendation, linking to its details page', async () => {
    const params = await open('/recommendations', recommendationPage());

    expect(params.keys().sort()).toEqual(['page', 'size']);
    const cards = el().querySelectorAll<HTMLAnchorElement>('a.card');
    expect(cards.length).toBe(2);
    expect(cards[0].getAttribute('href')).toBe('/movies/movie-004');
    expect(cards[0].textContent).toContain('Interstellar');
    expect(cards[0].textContent).toContain('2014');
    expect(cards[0].textContent).toContain('Drama, Science Fiction');
    expect(cards[0].textContent).toContain('4.1');
    expect(cards[0].textContent).toContain('9 ratings');
    expect(cards[1].textContent).toContain('Not rated yet');
    expect(el().querySelector('.notice')).toBeNull();
  });

  it('has a Share button on each card, outside the card link', async () => {
    await open('/recommendations', recommendationPage());

    const shares = [...el().querySelectorAll<HTMLButtonElement>('.card-actions button.share')];
    expect(shares.map((b) => b.getAttribute('aria-label'))).toEqual(['Share Interstellar', expect.any(String)]);
    expect(el().querySelector('a.card button')).toBeNull();
  });

  it('reads the filters and the 1-based page from the URL', async () => {
    const params = await open(
      '/recommendations?genre=Drama&year=2014&page=2',
      recommendationPage({ page: 1, totalElements: 30, totalPages: 2 }),
    );

    expect(params.get('genre')).toBe('Drama');
    expect(params.get('year')).toBe('2014');
    expect(params.get('page')).toBe('1');
    expect(genreSelect().value).toBe('Drama');
    expect(el().querySelector<HTMLInputElement>('input[formControlName="year"]')!.value).toBe('2014');
    expect(el().textContent).toContain('Page 2 of 2');
  });

  it('writes the filters to the URL, back to page 1, and reloads', async () => {
    await open('/recommendations?page=2', recommendationPage({ page: 1, totalPages: 2 }));

    type('year', '2014');
    await pickGenre('Science Fiction');

    expect(router.url).toBe('/recommendations?genre=Science%20Fiction&year=2014');
    const req = backend.expectOne(isRecommendations);
    expect(req.request.params.get('genre')).toBe('Science Fiction');
    expect(req.request.params.get('year')).toBe('2014');
    expect(req.request.params.get('page')).toBe('0');
    req.flush(recommendationPage());
  });

  describe('genre select', () => {
    const options = () => [...genreSelect().options].map((o) => o.text.trim());

    it('lists "All genres" first, then the genre list', async () => {
      await open('/recommendations', recommendationPage());

      expect(options()).toEqual(['All genres', ...GENRES]);
      expect(genreSelect().value).toBe('');
      expect(el().querySelector('label select')).toBe(genreSelect());
    });

    it('keeps a ?genre= that is not in the list as a selected option, and still filters', async () => {
      const params = await open('/recommendations?genre=drama', recommendationPage());

      expect(params.get('genre')).toBe('drama');
      expect(options()).toEqual(['All genres', 'drama', ...GENRES]);
      expect(genreSelect().value).toBe('drama');
    });

    it('"All genres" removes the genre from the URL and goes back to page 1', async () => {
      await open(
        '/recommendations?genre=Drama&year=2014&page=2',
        recommendationPage({ page: 1, totalPages: 2 }),
      );

      await pickGenre('');

      expect(router.url).toBe('/recommendations?year=2014');
      const req = backend.expectOne(isRecommendations);
      expect(req.request.params.has('genre')).toBe(false);
      expect(req.request.params.get('page')).toBe('0');
      req.flush(recommendationPage());
    });

    it('loads the genre list once per visit, not on each filter change', async () => {
      await open('/recommendations', recommendationPage());

      await pickGenre('Action');
      backend.expectOne(isRecommendations).flush(recommendationPage());

      backend.expectNone(GENRES_URL);
    });

    it('still loads the recommendations when the genre list fails, keeping the URL genre', async () => {
      await harness.navigateByUrl('/recommendations?genre=Drama');
      backend
        .expectOne(GENRES_URL)
        .flush({ status: 500, title: 'Internal Server Error' }, { status: 500, statusText: 'Server Error' });
      const req = backend.expectOne(isRecommendations);
      expect(req.request.params.get('genre')).toBe('Drama');
      req.flush(recommendationPage());
      await harness.fixture.whenStable();

      expect(el().querySelectorAll('a.card').length).toBe(2);
      expect(el().querySelector('[role="status"]')?.textContent).toContain('Could not load the genre list');
      expect(options()).toEqual(['All genres', 'Drama']);
      expect(genreSelect().value).toBe('Drama');
    });
  });

  it('clears the filters from the URL', async () => {
    await open('/recommendations?genre=Drama&year=2014', recommendationPage());

    el().querySelector<HTMLButtonElement>('.actions button.link')!.click();
    await harness.fixture.whenStable();

    expect(router.url).toBe('/recommendations');
    backend.expectOne(isRecommendations).flush(recommendationPage());
  });

  it('blocks a year that is not 4 digits: no navigation, no request', async () => {
    await open('/recommendations', recommendationPage());

    type('year', '99');
    await submit();

    expect(router.url).toBe('/recommendations');
    backend.expectNone(isRecommendations);
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('Enter a 4-digit year');
  });

  it('does not call the API with a bad year from a shared URL', async () => {
    await harness.navigateByUrl('/recommendations?year=abc');
    backend.expectOne(GENRES_URL).flush(GENRES);
    await harness.fixture.whenStable();

    backend.expectNone(isRecommendations);
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('Enter a 4-digit year');
    expect(el().textContent).not.toContain('Loading');
  });

  it('asks to rate movies when there are no recommendations and no filters', async () => {
    await open('/recommendations', EMPTY);

    expect(el().textContent).toContain('No recommendations yet: rate a few more movies.');
    expect(el().querySelector('app-state .actions a')?.getAttribute('href')).toBe('/');
    expect(el().querySelector('.pager')).toBeNull();
  });

  it('offers to clear the filters when they match nothing', async () => {
    await open('/recommendations?genre=Westerns', EMPTY);

    expect(el().textContent).toContain('No recommendations match these filters.');
    expect(el().textContent).not.toContain('rate a few more movies');
  });

  it('says the list is popular movies when the user has no ratings yet', async () => {
    await open('/recommendations', recommendationPage({ personalized: false }));

    expect(el().querySelector('.notice')?.textContent).toContain('popular movies');
    // Popular movies are not picked by similar users: no "Liked by" reason, no subtitle.
    expect(el().querySelector('.why')).toBeNull();
    expect(el().textContent).not.toContain('users who rate like you');
  });

  it('shows why each movie is recommended (similar users) on a personalized list', async () => {
    await open(
      '/recommendations',
      recommendationPage({
        content: [
          { ...recommendationPage().content[0], similarUsersCount: 8 },
          { ...recommendationPage().content[1], similarUsersCount: 1 },
        ],
      }),
    );

    const reasons = [...el().querySelectorAll('.card-actions .why')].map((s) => s.textContent?.trim());
    expect(reasons).toEqual(['Liked by 8 users like you', 'Liked by 1 user like you']);
    expect(el().textContent).toContain('Movies rated highly by users who rate like you.');
  });

  it('shows the ProblemDetail message on error', async () => {
    await harness.navigateByUrl('/recommendations?year=2014');
    backend.expectOne(GENRES_URL).flush(GENRES);
    backend
      .expectOne(isRecommendations)
      .flush(
        { status: 400, title: 'Invalid Request', detail: 'Invalid value for parameter: year' },
        { status: 400, statusText: 'Bad Request' },
      );
    await harness.fixture.whenStable();

    expect(el().querySelector('[role="alert"]')?.textContent).toContain(
      'Invalid value for parameter: year',
    );
    expect(el().querySelector('.grid')).toBeNull();
  });
});
