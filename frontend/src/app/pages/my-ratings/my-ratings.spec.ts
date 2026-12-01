import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { MyRating } from '../../core/user/user.models';
import { MyRatings } from './my-ratings';

const MATRIX: MyRating = {
  movie: {
    id: 'movie-001',
    title: 'The Matrix',
    releaseYear: 1999,
    genres: ['Science Fiction'],
    averageRating: 4.5,
    ratingCount: 2,
  },
  score: 4,
  updatedAt: '2026-11-15T10:00:00Z',
};

describe('MyRatings', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MyRatings],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  let fixture: ComponentFixture<MyRatings>;

  async function render(flush: (req: ReturnType<HttpTestingController['expectOne']>) => void) {
    fixture = TestBed.createComponent(MyRatings);
    flush(backend.expectOne({ method: 'GET', url: '/api/users/me/ratings' }));
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists each rated movie with a link, my score and the average', async () => {
    const el = await render((req) => req.flush([MATRIX]));

    const link = el.querySelector('a.title') as HTMLAnchorElement;
    expect(link.textContent).toBe('The Matrix');
    expect(link.getAttribute('href')).toBe('/movies/movie-001');
    expect(el.textContent).toContain('(1999)');
    expect(el.textContent).toContain('Science Fiction');
    // Shared star-rating: stars hidden from screen readers, the score is text.
    const score = el.querySelector('.score')!;
    expect(score.textContent).toContain('Your rating:');
    expect(score.textContent).toContain('4/5');
    expect(score.querySelectorAll('.stars .on').length).toBe(4);
    expect(score.querySelector('.stars')!.getAttribute('aria-hidden')).toBe('true');
    expect(el.textContent).toContain('average 4.5 (2)');
  });

  it('shows an empty state with a link to the movies', async () => {
    const el = await render((req) => req.flush([]));

    expect(el.textContent).toContain("You haven't rated any movies yet.");
    expect(el.querySelector('a[href="/"]')).not.toBeNull();
  });

  it('shows the error message when loading fails', async () => {
    const el = await render((req) =>
      req.flush(
        { status: 500, title: 'Internal Server Error', detail: 'unexpected error' },
        { status: 500, statusText: 'Server Error' },
      ),
    );

    expect(el.querySelector('[role="alert"]')!.textContent).toContain('unexpected error');
  });

  describe('remove', () => {
    const DUNE: MyRating = {
      ...MATRIX,
      movie: { ...MATRIX.movie, id: 'movie-002', title: 'Dune' },
      score: 3,
    };
    const rows = (el: HTMLElement) => [...el.querySelectorAll('.ratings li')];
    const removeButtons = (el: HTMLElement) => [...el.querySelectorAll<HTMLButtonElement>('button.remove')];

    it('DELETEs the rating and drops only that row after the 204', async () => {
      const el = await render((req) => req.flush([MATRIX, DUNE]));

      removeButtons(el)[0].click();
      await fixture.whenStable();
      expect(removeButtons(el).every((b) => b.disabled)).toBe(true);

      backend
        .expectOne({ method: 'DELETE', url: '/api/ratings/movie-001' })
        .flush(null, { status: 204, statusText: 'No Content' });
      await fixture.whenStable();

      expect(rows(el).length).toBe(1);
      expect(el.textContent).not.toContain('The Matrix');
      expect(el.textContent).toContain('Dune');
      expect(removeButtons(el)[0].disabled).toBe(false);
    });

    it('shows the error on that row only and keeps the row', async () => {
      const el = await render((req) => req.flush([MATRIX, DUNE]));

      removeButtons(el)[1].click();
      // rating-service error body is not ProblemDetail, so the fallback message is shown.
      backend
        .expectOne({ method: 'DELETE', url: '/api/ratings/movie-002' })
        .flush(
          { status: 500, error: 'Internal Server Error', message: 'An unexpected error occurred' },
          { status: 500, statusText: 'Internal Server Error' },
        );
      await fixture.whenStable();

      expect(rows(el).length).toBe(2);
      expect(rows(el)[0].querySelector('[role="alert"]')).toBeNull();
      expect(rows(el)[1].querySelector('[role="alert"]')!.textContent).toContain(
        'Could not remove your rating. Try again.',
      );
      expect(removeButtons(el).every((b) => !b.disabled)).toBe(true);
    });
  });
});
