import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { MovieSummary } from '../../core/movie/movie.models';
import { WatchlistApi } from '../../core/movie/watchlist.api';
import { problemMessage } from '../../core/problem-detail';
import { Icon } from '../../shared/icon/icon';
import { MovieCard } from '../../shared/movie-card/movie-card';
import { ShareButton } from '../../shared/share-button/share-button';
import { State } from '../../shared/state/state';

@Component({
  imports: [RouterLink, Icon, MovieCard, ShareButton, State],
  selector: 'app-watchlist',
  styleUrl: './watchlist.css',
  templateUrl: './watchlist.html',
})
export class Watchlist {
  private readonly watchlistApi = inject(WatchlistApi);
  private readonly destroyRef = inject(DestroyRef);

  /** null while loading. */
  protected readonly movies = signal<MovieSummary[] | null>(null);
  protected readonly error = signal<string | null>(null);
  /** Ids with a DELETE running: their Remove button is locked (no double DELETE). */
  protected readonly removing = signal<ReadonlySet<string>>(new Set());
  /** Last failed remove, shown on that movie's card. */
  protected readonly removeError = signal<{ id: string; message: string } | null>(null);

  constructor() {
    this.watchlistApi
      .getWatchlist()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (movies) => this.movies.set(movies),
        error: (err) => this.error.set(problemMessage(err, 'Could not load your watchlist.')),
      });
  }

  protected remove(movie: MovieSummary): void {
    if (this.removing().has(movie.id)) return;
    this.setRemoving(movie.id, true);
    this.removeError.set(null);

    this.watchlistApi
      .remove(movie.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        // Taken out of the list only after the server's 204, never before.
        next: () => {
          this.movies.update((list) => list && list.filter((m) => m.id !== movie.id));
          this.setRemoving(movie.id, false);
        },
        error: (err) => {
          this.removeError.set({
            id: movie.id,
            message: problemMessage(err, 'Could not remove it. Try again.'),
          });
          this.setRemoving(movie.id, false);
        },
      });
  }

  private setRemoving(id: string, on: boolean): void {
    this.removing.update((ids) => {
      const next = new Set(ids);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }
}
