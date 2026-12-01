import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { problemMessage } from '../../core/problem-detail';
import { RatingApi } from '../../core/rating/rating.api';
import { UserApi } from '../../core/user/user.api';
import { MyRating } from '../../core/user/user.models';
import { Icon } from '../../shared/icon/icon';
import { Poster } from '../../shared/poster/poster';
import { StarRating } from '../../shared/star-rating/star-rating';
import { State } from '../../shared/state/state';

@Component({
  imports: [RouterLink, DatePipe, DecimalPipe, Icon, Poster, StarRating, State],
  selector: 'app-my-ratings',
  styleUrl: './my-ratings.css',
  templateUrl: './my-ratings.html',
})
export class MyRatings {
  private readonly userApi = inject(UserApi);
  private readonly ratingApi = inject(RatingApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly ratings = signal<MyRating[] | null>(null);
  protected readonly error = signal<string | null>(null);
  /** Movie whose rating is being removed; one at a time, all Remove buttons wait. */
  protected readonly removingId = signal<string | null>(null);
  /** Error of the last failed remove, shown on that row only. */
  protected readonly rowError = signal<{ movieId: string; message: string } | null>(null);

  constructor() {
    this.userApi.getMyRatings().subscribe({
      next: (ratings) => this.ratings.set(ratings),
      error: (err) => this.error.set(problemMessage(err, 'Could not load your ratings.')),
    });
  }

  protected remove(movieId: string): void {
    if (this.removingId()) return;
    this.removingId.set(movieId);
    this.rowError.set(null);

    this.ratingApi
      .remove(movieId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        // Row dropped only after the 204: the RATED relationship is gone on the server.
        next: () => {
          this.ratings.update((list) => list && list.filter((r) => r.movie.id !== movieId));
          this.removingId.set(null);
        },
        error: (err) => {
          // A 404 (already removed elsewhere) gets the same message: simplest, rare case.
          const message = problemMessage(err, 'Could not remove your rating. Try again.');
          this.rowError.set({ movieId, message });
          this.removingId.set(null);
        },
      });
  }
}
