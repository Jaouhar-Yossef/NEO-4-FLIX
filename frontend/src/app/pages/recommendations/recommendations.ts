import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { catchError, map, of, switchMap, tap } from 'rxjs';

import { MovieApi } from '../../core/movie/movie.api';
import { problemMessage } from '../../core/problem-detail';
import { RecommendationApi } from '../../core/recommendation/recommendation.api';
import { RecommendationPage } from '../../core/recommendation/recommendation.models';
import { MovieCard } from '../../shared/movie-card/movie-card';
import { Pager } from '../../shared/pager/pager';
import { ShareButton } from '../../shared/share-button/share-button';
import { State } from '../../shared/state/state';

const PAGE_SIZE = 20;
// Same cap as the home page: keeps page * size far from an int overflow in the backend.
const MAX_PAGE = 10_000;
// The API only filters on one exact year (no range yet).
const YEAR_PATTERN = /^\d{4}$/;
// The API rejects a genre longer than 100 characters.
const GENRE_MAX = 100;

interface Filters {
  genre: string;
  year: string;
  page: number;
}

/** Reads ?page= (1-based in the URL, 0-based in the API), never sends a bad value. */
function readPage(value: string | null): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, MAX_PAGE) : 1;
}

function readFilters(params: ParamMap): Filters {
  return {
    genre: (params.get('genre') ?? '').trim(),
    year: (params.get('year') ?? '').trim(),
    page: readPage(params.get('page')),
  };
}

@Component({
  imports: [ReactiveFormsModule, RouterLink, MovieCard, ShareButton, Pager, State],
  selector: 'app-recommendations',
  styleUrl: './recommendations.css',
  templateUrl: './recommendations.html',
})
export class Recommendations {
  private readonly api = inject(RecommendationApi);
  private readonly movieApi = inject(MovieApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly form = this.fb.group({
    genre: ['', Validators.maxLength(GENRE_MAX)],
    year: ['', Validators.pattern(YEAR_PATTERN)],
  });

  protected readonly page = signal(1);
  protected readonly filtered = signal(false);
  /** The URL's genre, for the extra option below. */
  private readonly urlGenre = signal('');
  protected readonly genres = signal<string[]>([]);
  protected readonly genresError = signal(false);
  /** A ?genre= not in the list (old link, other case) still filters, so it stays as an option. */
  protected readonly genreOptions = computed(() => {
    const current = this.urlGenre();
    const list = this.genres();
    return current !== '' && !list.includes(current) ? [current, ...list] : list;
  });
  protected readonly result = signal<RecommendationPage | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  constructor() {
    // Loaded once per visit. On error the list still loads: the select keeps the URL's genre only.
    this.movieApi
      .genres()
      .pipe(
        catchError(() => {
          this.genresError.set(true);
          return of([]);
        }),
        takeUntilDestroyed(),
      )
      .subscribe((genres) => this.genres.set(genres));

    // Picking a genre applies the filters right away (back to page 1). The URL sets the form
    // with emitEvent: false, so only the user's own pick gets here.
    this.form.controls.genre.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.apply());

    // The URL is the source of truth: the form only writes it, this reads it and loads.
    // switchMap: new filters cancel the request for the previous ones.
    this.route.queryParamMap
      .pipe(
        map(readFilters),
        tap((f) => {
          this.page.set(f.page);
          this.filtered.set(f.genre !== '' || f.year !== '');
          this.urlGenre.set(f.genre);
          this.form.setValue({ genre: f.genre, year: f.year }, { emitEvent: false });
          // A bad value from a shared URL shows its error right away, and is never sent.
          this.form.markAllAsTouched();
          this.result.set(null);
          this.error.set(null);
          this.loading.set(this.form.valid);
        }),
        switchMap((f) => {
          if (this.form.invalid) {
            return of(null);
          }
          const query = {
            genre: f.genre || undefined,
            year: f.year ? Number(f.year) : undefined,
            page: f.page - 1,
            size: PAGE_SIZE,
          };
          return this.api.list(query).pipe(
            catchError((err) => {
              this.error.set(problemMessage(err, 'Could not load your recommendations.'));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.result.set(result);
        this.loading.set(false);
      });
  }

  /** Writes the filters to the URL (back to page 1); the URL change reloads the list. */
  protected apply(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { genre, year } = this.form.getRawValue();
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { genre: genre.trim() || null, year: year.trim() || null, page: null },
    });
  }

  protected clear(): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  /** Year error shown under the form and linked to the input with aria-describedby. */
  protected yearInvalid(): boolean {
    const year = this.form.controls.year;
    return year.touched && year.invalid;
  }

  protected totalPages(result: RecommendationPage): number {
    return Math.max(1, result.totalPages);
  }
}
