export interface MovieSummary {
  id: string;
  title: string;
  releaseYear: number | null;
  genres: string[];
  averageRating: number | null;
  ratingCount: number;
  /** https image URL, or null/missing: the UI then draws a generated poster. */
  posterUrl?: string | null;
}

/** GET /api/movies/{id}: myRating is null until the user rates the movie. */
export interface MovieDetails extends MovieSummary {
  myRating: number | null;
  inWatchlist: boolean;
}

export interface MoviePage {
  content: MovieSummary[];
  page: number;
  size: number;
  totalElements: number;
}

/** POST/PUT /api/movies body (ADMIN). Genre names not in the database are created by the backend. */
export interface MovieRequest {
  title: string;
  releaseYear: number;
  genres: string[];
  /** https only; null = no poster. */
  posterUrl: string | null;
}

/** POST/PUT response: the movie entity. Only id is used; its genres are objects, not names. */
export interface SavedMovie {
  id: string;
}

/** title: contains, any case. genre: exact name, any case. year: exact release year. */
export interface MovieQuery {
  title?: string;
  genre?: string;
  year?: number;
  page: number;
  size: number;
}
