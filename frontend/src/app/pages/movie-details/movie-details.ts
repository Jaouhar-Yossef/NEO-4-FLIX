import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, of, switchMap, tap } from 'rxjs';

import { TokenService } from '../../core/auth/token.service';
import { MovieApi } from '../../core/movie/movie.api';
import { WatchlistApi } from '../../core/movie/watchlist.api';
// Aliased: the component class is already called MovieDetails (used by the route).
import { MovieDetails as Movie } from '../../core/movie/movie.models';
import { problemMessage } from '../../core/problem-detail';
import { RatingApi } from '../../core/rating/rating.api';
import { Icon } from '../../shared/icon/icon';
import { Poster } from '../../shared/poster/poster';
import { ShareButton } from '../../shared/share-button/share-button';
import { StarRating } from '../../shared/star-rating/star-rating';
import { State } from '../../shared/state/state';

@Component({
  imports: [RouterLink, Icon, ShareButton, Poster, StarRating, State],
  selector: 'app-movie-details',
  styleUrl: './movie-details.css',
  templateUrl: './movie-details.html',
})
export class MovieDetails {
  private readonly movieApi = inject(MovieApi);
  private readonly ratingApi = inject(RatingApi);
  private readonly watchlistApi = inject(WatchlistApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  protected readonly tokens = inject(TokenService);

  /** Route param :id. */
  readonly id = input.required<string>();
  /** ?page= and the search of the home page the user came from (set by the home card). */
  readonly page = input<string>();
  readonly title = input<string>();
  readonly genre = input<string>();
  readonly year = input<string>();

  protected readonly movie = signal<Movie | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly watchlistSaving = signal(false);
  protected readonly watchlistError = signal<string | null>(null);
  /** Admin delete: the first click asks for confirmation in the page (no confirm(), CSP-safe). */
  protected readonly confirmingDelete = signal(false);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  /** Only a valid page above 1 goes back into the link; page 1 is the bare home URL. */
  protected readonly backPage = computed(() => {
    const n = Number(this.page());
    return Number.isInteger(n) && n > 1 ? n : null;
  });
  /** Back link query: empty values are dropped; the home page validates the rest itself. */
  protected readonly backQuery = computed(() => ({
    title: this.title() || null,
    genre: this.genre() || null,
    year: this.year() || null,
    page: this.backPage(),
  }));

  constructor() {
    // switchMap: opening another movie cancels the request for the previous one.
    toObservable(this.id)
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.notFound.set(false);
          this.error.set(null);
          this.saveError.set(null);
          this.watchlistError.set(null);
          this.confirmingDelete.set(false);
          this.deleteError.set(null);
        }),
        switchMap((id) =>
          this.movieApi.getById(id).pipe(
            catchError((err) => {
              if (err instanceof HttpErrorResponse && err.status === 404) {
                this.notFound.set(true);
              } else {
                this.error.set(problemMessage(err, 'Could not load the movie.'));
              }
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((movie) => {
        this.movie.set(movie);
        this.loading.set(false);
      });
  }

  protected rate(value: number): void {
    const movie = this.movie();
    // Ignore clicks during a save (no parallel requests, no double POST) and on the current
    // rating (a PUT that changes nothing).
    if (!movie || this.saving() || value === movie.myRating) return;
    this.saving.set(true);
    this.saveError.set(null);

    // First rating creates it (POST); later changes update it (PUT). POST twice would be a 409.
    const save =
      movie.myRating === null
        ? this.ratingApi.create(movie.id, value)
        : this.ratingApi.update(movie.id, value);

    save
      .pipe(
        // Keep the saved rating even if the refresh below fails, so the next click sends PUT.
        tap((saved) => this.movie.update((m) => m && { ...m, myRating: saved.rating })),
        // Average and count come from the server; never computed in the browser.
        switchMap(() =>
          this.movieApi.getById(movie.id).pipe(
            catchError(() => {
              this.saveError.set('Rating saved, but the average could not be refreshed.');
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (fresh) => {
          if (fresh) this.movie.set(fresh);
          this.saving.set(false);
        },
        error: (err) => {
          // rating-service errors are not ProblemDetail yet, so this is usually the fallback.
          this.saveError.set(problemMessage(err, 'Could not save your rating. Try again.'));
          this.saving.set(false);
        },
      });
  }

  protected removeRating(): void {
    const movie = this.movie();
    // Shares the saving lock with rate(): no star click and no second DELETE during a remove.
    if (!movie || this.saving() || movie.myRating === null) return;
    this.saving.set(true);
    this.saveError.set(null);

    this.ratingApi
      .remove(movie.id)
      .pipe(
        // Cleared after the 204, so the next star click sends POST even if the refresh fails.
        tap(() => this.movie.update((m) => m && { ...m, myRating: null })),
        // Average and count come from the server; never computed in the browser.
        switchMap(() =>
          this.movieApi.getById(movie.id).pipe(
            catchError(() => {
              this.saveError.set('Rating removed, but the average could not be refreshed.');
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (fresh) => {
          if (fresh) this.movie.set(fresh);
          this.saving.set(false);
        },
        error: (err) => {
          // A 404 (already removed elsewhere) gets the same message: simplest, rare case.
          this.saveError.set(problemMessage(err, 'Could not remove your rating. Try again.'));
          this.saving.set(false);
        },
      });
  }

  protected toggleWatchlist(): void {
    const movie = this.movie();
    // Locked while saving: no parallel POST/DELETE for the same movie.
    if (!movie || this.watchlistSaving()) return;
    this.watchlistSaving.set(true);
    this.watchlistError.set(null);

    const adding = !movie.inWatchlist;
    const save = adding ? this.watchlistApi.add(movie.id) : this.watchlistApi.remove(movie.id);

    save.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      // Only changed after the 204: POST/DELETE are idempotent, so 204 means the server now
      // has (or no longer has) the WATCHLIST relationship. Never changed before the answer.
      next: () => {
        this.movie.update((m) => m && { ...m, inWatchlist: adding });
        this.watchlistSaving.set(false);
      },
      error: (err) => {
        const fallback = adding
          ? 'Could not add to your watchlist. Try again.'
          : 'Could not remove from your watchlist. Try again.';
        this.watchlistError.set(problemMessage(err, fallback));
        this.watchlistSaving.set(false);
      },
    });
  }

  protected deleteMovie(): void {
    const movie = this.movie();
    // Locked while deleting: no second DELETE.
    if (!movie || this.deleting()) return;
    this.deleting.set(true);
    this.deleteError.set(null);

    this.movieApi
      .remove(movie.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.router.navigate(['/']),
        error: (err) => {
          this.deleteError.set(problemMessage(err, 'Could not delete the movie. Try again.'));
          this.deleting.set(false);
        },
      });
  }
}
