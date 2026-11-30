import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API_BASE } from '../api';
import { MovieDetails, MoviePage, MovieQuery, MovieRequest, SavedMovie } from './movie.models';

/** docs/api.md §5: movie search, paged (sorted by title by default). */
@Injectable({ providedIn: 'root' })
export class MovieApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE}/movies`;

  list(query: MovieQuery): Observable<MoviePage> {
    let params = new HttpParams().set('page', query.page).set('size', query.size);
    // Filters are only sent when set, so an unfiltered call has no empty params.
    if (query.title) {
      params = params.set('title', query.title);
    }
    if (query.genre) {
      params = params.set('genre', query.genre);
    }
    if (query.year !== undefined) {
      params = params.set('year', query.year);
    }
    return this.http.get<MoviePage>(this.base, { params });
  }

  /** Distinct genre names, sorted A–Z ([] when none). Not cached: each page loads it once. */
  genres(): Observable<string[]> {
    return this.http.get<string[]>(`${this.base}/genres`);
  }

  /** 404 ProblemDetail for an unknown id. The id is encoded: it can come from a shared link. */
  getById(id: string): Observable<MovieDetails> {
    return this.http.get<MovieDetails>(`${this.base}/${encodeURIComponent(id)}`);
  }

  /** ADMIN only (the gateway answers 403 to others). */
  create(body: MovieRequest): Observable<SavedMovie> {
    return this.http.post<SavedMovie>(this.base, body);
  }

  /** ADMIN only; 404 ProblemDetail for an unknown id. */
  update(id: string, body: MovieRequest): Observable<SavedMovie> {
    return this.http.put<SavedMovie>(`${this.base}/${encodeURIComponent(id)}`, body);
  }

  /** ADMIN only; 200 with an empty body. Also removes the movie's ratings and watchlist links. */
  remove(id: string): Observable<unknown> {
    return this.http.delete(`${this.base}/${encodeURIComponent(id)}`);
  }
}
