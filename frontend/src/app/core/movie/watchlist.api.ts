import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API_BASE } from '../api';
import { MovieSummary } from './movie.models';

/**
 * docs/api.md §9: the logged-in user's watchlist (movie-service).
 * add and remove answer 204 and are idempotent; an unknown movie id is a 404 ProblemDetail.
 */
@Injectable({ providedIn: 'root' })
export class WatchlistApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE}/movies/me/watchlist`;

  /** All the user's movies, sorted by title, not paged ([] when empty). */
  getWatchlist(): Observable<MovieSummary[]> {
    return this.http.get<MovieSummary[]>(this.base);
  }

  // The id is encoded: it can come from a shared link.
  add(movieId: string): Observable<void> {
    return this.http.post<void>(`${this.base}/${encodeURIComponent(movieId)}`, null);
  }

  remove(movieId: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${encodeURIComponent(movieId)}`);
  }
}
