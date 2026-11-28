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

  /** Opens the url, answers the request and returns its params. */
  async function open(url: string, body: RecommendationPage) {
    await harness.navigateByUrl(url);
    const req = backend.expectOne(isRecommendations);
    req.flush(body);
    await harness.fixture.whenStable();
    return req.request.params;
  }

  function type(name: 'genre' | 'year', value: string): void {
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

  it('reads the filters and the 1-based page from the URL', async () => {
    const params = await open(
      '/recommendations?genre=Drama&year=2014&page=2',
      recommendationPage({ page: 1, totalElements: 30, totalPages: 2 }),
    );

    expect(params.get('genre')).toBe('Drama');
    expect(params.get('year')).toBe('2014');
    expect(params.get('page')).toBe('1');
    expect(el().querySelector<HTMLInputElement>('input[formControlName="genre"]')!.value).toBe('Drama');
    expect(el().querySelector<HTMLInputElement>('input[formControlName="year"]')!.value).toBe('2014');
    expect(el().textContent).toContain('Page 2 of 2');
  });

  it('writes the filters to the URL, back to page 1, and reloads', async () => {
    await open('/recommendations?page=2', recommendationPage({ page: 1, totalPages: 2 }));

    type('genre', '  Science Fiction ');
    type('year', '2014');
    await submit();

    expect(router.url).toBe('/recommendations?genre=Science%20Fiction&year=2014');
    const req = backend.expectOne(isRecommendations);
    expect(req.request.params.get('genre')).toBe('Science Fiction');
    expect(req.request.params.get('year')).toBe('2014');
    expect(req.request.params.get('page')).toBe('0');
    req.flush(recommendationPage());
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
    await harness.fixture.whenStable();

    backend.expectNone(isRecommendations);
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('Enter a 4-digit year');
    expect(el().textContent).not.toContain('Loading');
  });

  it('asks to rate movies when there are no recommendations and no filters', async () => {
    await open('/recommendations', EMPTY);

    expect(el().textContent).toContain('No recommendations yet: rate a few more movies.');
    expect(el().querySelector('.empty a')?.getAttribute('href')).toBe('/');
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
  });

  it('shows the ProblemDetail message on error', async () => {
    await harness.navigateByUrl('/recommendations?year=2014');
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
