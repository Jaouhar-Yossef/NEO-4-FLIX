import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { RecommendationApi } from './recommendation.api';
import { RecommendationPage } from './recommendation.models';

const PAGE: RecommendationPage = {
  content: [
    {
      id: 'movie-004',
      title: 'Interstellar',
      releaseYear: 2014,
      genres: ['Drama', 'Science Fiction'],
      averageRating: 4.1,
      ratingCount: 9,
      relevanceScore: 4.6,
      similarUsersCount: 8,
    },
  ],
  page: 0,
  size: 20,
  totalElements: 1,
  totalPages: 1,
  personalized: true,
};

describe('RecommendationApi', () => {
  let api: RecommendationApi;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(RecommendationApi);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('list sends page and size only when there are no filters', () => {
    let result: RecommendationPage | undefined;
    api.list({ page: 0, size: 20 }).subscribe((page) => (result = page));

    const req = backend.expectOne((r) => r.url === '/api/recommendations');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.keys().sort()).toEqual(['page', 'size']);
    expect(req.request.params.get('page')).toBe('0');
    expect(req.request.params.get('size')).toBe('20');
    req.flush(PAGE);

    expect(result).toEqual(PAGE);
  });

  it('list sends genre and year when set', () => {
    api.list({ genre: 'Science Fiction', year: 2014, page: 1, size: 20 }).subscribe();

    const req = backend.expectOne((r) => r.url === '/api/recommendations');
    expect(req.request.params.get('genre')).toBe('Science Fiction');
    expect(req.request.params.get('year')).toBe('2014');
    expect(req.request.params.get('page')).toBe('1');
    req.flush(PAGE);
  });

  it('list does not send an empty genre', () => {
    api.list({ genre: '', page: 0, size: 20 }).subscribe();

    const req = backend.expectOne((r) => r.url === '/api/recommendations');
    expect(req.request.params.has('genre')).toBe(false);
    req.flush(PAGE);
  });

  it('list passes a ProblemDetail error through', () => {
    let status = 0;
    api.list({ year: 99999, page: 0, size: 20 }).subscribe({ error: (err) => (status = err.status) });

    backend
      .expectOne((r) => r.url === '/api/recommendations')
      .flush(
        { status: 400, title: 'Invalid Request', detail: 'Invalid value for parameter: year' },
        { status: 400, statusText: 'Bad Request' },
      );

    expect(status).toBe(400);
  });
});
