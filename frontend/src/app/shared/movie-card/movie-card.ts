import { Component, input } from '@angular/core';
import { Params, RouterLink } from '@angular/router';

import { MovieSummary } from '../../core/movie/movie.models';
import { Poster } from '../poster/poster';
import { StarRating } from '../star-rating/star-rating';

/**
 * One movie in a grid (home, recommendations, watchlist): a link to movies/:id.
 * Buttons (Share, Remove) are projected into an actions row *after* the link, never inside it:
 * a button inside an <a> is invalid HTML and its click would also follow the link.
 */
@Component({
  imports: [RouterLink, Poster, StarRating],
  selector: 'app-movie-card',
  styleUrl: './movie-card.css',
  templateUrl: './movie-card.html',
})
export class MovieCard {
  readonly movie = input.required<MovieSummary>();
  /** Optional query for the details link (home passes its search so "Back" returns to it). */
  readonly queryParams = input<Params | null>(null);
}
