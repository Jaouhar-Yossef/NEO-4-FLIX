import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { MovieApi } from '../../core/movie/movie.api';
import { problemMessage } from '../../core/problem-detail';
import { Poster } from '../../shared/poster/poster';

/** Admin page for admin/movies/new (create) and admin/movies/:id/edit (edit). */
@Component({
  selector: 'app-movie-form',
  imports: [ReactiveFormsModule, RouterLink, Poster],
  templateUrl: './movie-form.html',
  styleUrl: './movie-form.css',
})
export class MovieForm implements OnInit {
  private readonly movieApi = inject(MovieApi);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Route param :id; undefined on the create route. */
  readonly id = input<string>();

  protected readonly genreOptions = signal<string[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  // Same rules as the backend MovieRequest, so its validation errors (not ProblemDetail yet,
  // NEO-30) don't happen. pattern(/\S/): required alone accepts a title of only spaces.
  protected readonly form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(200), Validators.pattern(/\S/)]],
    releaseYear: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(1888),
      Validators.max(2100),
      Validators.pattern(/^\d+$/),
    ]),
    // Only names from GET /movies/genres: the backend creates any unknown name as a new genre.
    genres: this.fb.control<string[]>([], Validators.required),
    // Optional. Same rule as the backend: https only, blank = no poster.
    posterUrl: ['', [Validators.maxLength(500), Validators.pattern(/^\s*(https:\/\/\S+)?\s*$/)]],
  });

  ngOnInit(): void {
    this.movieApi
      .genres()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (names) => {
          this.genreOptions.update((current) => [...new Set([...names, ...current])].sort());
          if (!this.id()) this.loading.set(false);
        },
        error: (err) => {
          this.loadError.set(problemMessage(err, 'Could not load the genres.'));
          this.loading.set(false);
        },
      });

    const id = this.id();
    if (!id) return;
    this.movieApi
      .getById(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (movie) => {
          this.form.setValue({
            title: movie.title,
            releaseYear: movie.releaseYear,
            genres: movie.genres,
            posterUrl: movie.posterUrl ?? '',
          });
          // Keeps the movie's own genres checkable even if the list request failed or lags.
          this.genreOptions.update((current) => [...new Set([...current, ...movie.genres])].sort());
          this.loading.set(false);
        },
        error: (err) => {
          const notFound = err instanceof HttpErrorResponse && err.status === 404;
          this.loadError.set(notFound ? 'Movie not found.' : problemMessage(err, 'Could not load the movie.'));
          this.loading.set(false);
        },
      });
  }

  protected isChecked(genre: string): boolean {
    return this.form.controls.genres.value.includes(genre);
  }

  protected toggleGenre(genre: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const control = this.form.controls.genres;
    const others = control.value.filter((g) => g !== genre);
    control.setValue(checked ? [...others, genre] : others);
    control.markAsTouched();
  }

  protected submit(): void {
    // Locked while saving: no double POST.
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { title, releaseYear, genres, posterUrl } = this.form.getRawValue();
    const body = { title: title.trim(), releaseYear: releaseYear!, genres, posterUrl: posterUrl.trim() || null };
    const id = this.id();
    const save = id ? this.movieApi.update(id, body) : this.movieApi.create(body);

    this.saving.set(true);
    this.error.set(null);
    save.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => this.router.navigate(['/movies', saved.id]),
      error: (err) => {
        this.error.set(problemMessage(err, 'Could not save the movie. Check the fields and try again.'));
        this.saving.set(false);
      },
    });
  }
}
