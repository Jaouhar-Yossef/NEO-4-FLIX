import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API_BASE } from '../api';
import { RecommendationPage, RecommendationQuery } from './recommendation.models';

/** docs/api.md §7: recommendations for the logged-in user, paged (page is 0-based). */
@Injectable({ providedIn: 'root' })
export class RecommendationApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE}/recommendations`;

  list(query: RecommendationQuery): Observable<RecommendationPage> {
    let params = new HttpParams().set('page', query.page).set('size', query.size);
    // Filters are only sent when set, so an unfiltered call has no empty params.
    if (query.genre) {
      params = params.set('genre', query.genre);
    }
    if (query.year !== undefined) {
      params = params.set('year', query.year);
    }
    return this.http.get<RecommendationPage>(this.base, { params });
  }
}
