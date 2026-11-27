import { MovieSummary } from '../movie/movie.models';

/** docs/api.md §7: a movie summary plus how it was ranked. */
export interface Recommendation extends MovieSummary {
  relevanceScore: number;
  similarUsersCount: number;
}

/** personalized is false when the user has no ratings yet: the list is then popular movies. */
export interface RecommendationPage {
  content: Recommendation[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  personalized: boolean;
}

/** genre: exact name, any case. year: exact release year (no range in the API). */
export interface RecommendationQuery {
  genre?: string;
  year?: number;
  page: number;
  size: number;
}
