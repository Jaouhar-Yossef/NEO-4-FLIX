import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { MovieSummary } from '../../core/movie/movie.models';
import { MovieCard } from './movie-card';

const MOVIE: MovieSummary = {
  id: 'movie-001',
  title: 'The Matrix',
  releaseYear: 1999,
  genres: ['Action', 'Science Fiction'],
  averageRating: 4.333,
  ratingCount: 1,
};

@Component({
  imports: [MovieCard],
  template: `
    <app-movie-card [movie]="movie" [queryParams]="query">
      @if (withButton) {
        <button type="button">Share</button>
      }
    </app-movie-card>
  `,
})
class Host {
  movie = MOVIE;
  query: Record<string, string> | null = null;
  withButton = false;
}

describe('MovieCard', () => {
  async function render(change: Partial<Host> = {}): Promise<HTMLElement> {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(Host);
    Object.assign(fixture.componentInstance, change);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('links to the movie and shows title, year, genres and average', async () => {
    const el = await render();
    const link = el.querySelector<HTMLAnchorElement>('a.card')!;

    expect(link.getAttribute('href')).toBe('/movies/movie-001');
    expect(link.textContent).toContain('The Matrix');
    expect(link.textContent).toContain('1999');
    expect(link.textContent).toContain('Action, Science Fiction');
    expect(link.textContent).toContain('4.3');
    expect(link.textContent).toContain('(1 rating)');
  });

  it('shows "Not rated yet" without an average', async () => {
    const el = await render({ movie: { ...MOVIE, averageRating: null, ratingCount: 0 } });
    expect(el.querySelector('a.card')?.textContent).toContain('Not rated yet');
  });

  it('adds the query to the link', async () => {
    const el = await render({ query: { page: '2' } });
    expect(el.querySelector('a.card')?.getAttribute('href')).toBe('/movies/movie-001?page=2');
  });

  it('puts projected buttons after the link, not inside it', async () => {
    const el = await render({ withButton: true });

    expect(el.querySelector('a.card button')).toBeNull();
    expect(el.querySelector('.card-actions button')?.textContent).toBe('Share');
  });
});
