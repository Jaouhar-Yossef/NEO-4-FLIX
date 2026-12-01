package com.neo4flix.movieservice.movie;

import com.neo4flix.movieservice.common.exception.MovieNotFoundException;
import com.neo4flix.movieservice.genre.Genre;
import com.neo4flix.movieservice.genre.GenreRepository;
import com.neo4flix.movieservice.movie.dto.MovieDetailsRecord;
import com.neo4flix.movieservice.movie.dto.MovieDetailsResponse;
import com.neo4flix.movieservice.movie.dto.MoviePageResponse;
import com.neo4flix.movieservice.movie.dto.MovieRequest;
import com.neo4flix.movieservice.movie.dto.MovieSearchRecord;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.neo4flix.movieservice.common.exception.UserNotFoundException;

class MovieServiceTest {

        private static final String POSTER = "https://image.tmdb.org/t/p/w342/poster.jpg";

        private MovieRepository movieRepository;
        private GenreRepository genreRepository;
        private MovieService movieService;

        @BeforeEach
        void setUp() {
                movieRepository = mock(MovieRepository.class);
                genreRepository = mock(GenreRepository.class);
                movieService = new MovieService(movieRepository, genreRepository);
        }

        private MovieRequest validRequest(String title, int year, String... genres) {
                MovieRequest request = new MovieRequest();
                request.setTitle(title);
                request.setReleaseYear(year);
                request.setGenres(List.of(genres));
                return request;
        }

        @Test
        void createMovieShouldReuseExistingGenres() {
                Genre action = new Genre("genre-1", "Action");
                MovieRequest request = validRequest("  The Matrix  ", 1999, " Action ");

                when(genreRepository.findByName("Action")).thenReturn(Optional.of(action));
                when(movieRepository.save(any(Movie.class)))
                                .thenAnswer(invocation -> invocation.getArgument(0));

                Movie result = movieService.createMovie(request);

                assertNotNull(result.getId());
                assertTrue(result.getId().startsWith("movie-"));
                assertEquals("The Matrix", result.getTitle());
                assertEquals(1999, result.getReleaseYear());
                assertEquals(Set.of(action), result.getGenres());

                verify(genreRepository).findByName("Action");
                verify(genreRepository, never()).save(any(Genre.class));
                verify(movieRepository).save(any(Movie.class));
        }

        @Test
        void createMovieShouldStoreTrimmedPosterUrlAndBlankAsNull() {
                Genre action = new Genre("genre-1", "Action");
                when(genreRepository.findByName("Action")).thenReturn(Optional.of(action));
                when(movieRepository.save(any(Movie.class)))
                                .thenAnswer(invocation -> invocation.getArgument(0));

                MovieRequest withPoster = validRequest("The Matrix", 1999, "Action");
                withPoster.setPosterUrl("  " + POSTER + " ");
                assertEquals(POSTER, movieService.createMovie(withPoster).getPosterUrl());

                // Blank = no poster: null, so the UI shows its generated poster.
                MovieRequest blank = validRequest("The Matrix", 1999, "Action");
                blank.setPosterUrl("   ");
                assertNull(movieService.createMovie(blank).getPosterUrl());
        }

        @Test
        void createMovieShouldSaveNewGenres() {
                Genre drama = new Genre("genre-new", "Drama");
                MovieRequest request = validRequest("Inception", 2010, "Drama");

                when(genreRepository.findByName("Drama")).thenReturn(Optional.empty());
                when(genreRepository.save(any(Genre.class))).thenReturn(drama);
                when(movieRepository.save(any(Movie.class)))
                                .thenAnswer(invocation -> invocation.getArgument(0));

                Movie result = movieService.createMovie(request);

                assertEquals("Inception", result.getTitle());
                assertTrue(result.getGenres().contains(drama));

                verify(genreRepository).save(any(Genre.class));
                verify(movieRepository).save(any(Movie.class));
        }

        @Test
        void updateMovieShouldUpdateExistingMovie() {
                Movie movie = new Movie();
                movie.setId("movie-001");
                movie.setTitle("Old title");
                movie.setReleaseYear(2000);

                Genre action = new Genre("genre-1", "Action");
                MovieRequest request = validRequest("New title", 2020, "Action");

                when(movieRepository.findById("movie-001")).thenReturn(Optional.of(movie));
                when(genreRepository.findByName("Action")).thenReturn(Optional.of(action));
                when(movieRepository.save(movie)).thenReturn(movie);

                Movie result = movieService.updateMovie("movie-001", request);

                assertEquals("New title", result.getTitle());
                assertEquals(2020, result.getReleaseYear());
                assertEquals(Set.of(action), result.getGenres());

                verify(movieRepository).findById("movie-001");
                verify(movieRepository).save(movie);
        }

        @Test
        void updateMovieShouldThrowWhenMovieDoesNotExist() {
                MovieRequest request = validRequest("Updated title", 2020, "Action");

                when(movieRepository.findById("missing"))
                                .thenReturn(Optional.empty());

                MovieNotFoundException exception = assertThrows(
                                MovieNotFoundException.class,
                                () -> movieService.updateMovie("missing", request));

                assertEquals("Movie not found with id: missing", exception.getMessage());

                verify(movieRepository, never()).save(any(Movie.class));
                verifyNoInteractions(genreRepository);
        }

        @Test
        void searchMoviesShouldGroupGenresForSameMovie() {
                List<MovieSearchRecord> records = List.of(
                                new MovieSearchRecord("movie-001", "The Matrix", 1999,
                                                "Action", 4.8, 100L, null),
                                new MovieSearchRecord("movie-001", "The Matrix", 1999,
                                                "Sci-Fi", 4.8, 100L, null),
                                new MovieSearchRecord("movie-002", "Inception", 2010,
                                                "Sci-Fi", 4.6, 80L, null));

                when(movieRepository.searchMovies(
                                "Matrix", "Action", 1999, "title", "ASC", 0, 10))
                                .thenReturn(records);
                when(movieRepository.countMovies("Matrix", "Action", 1999))
                                .thenReturn(1L);

                MoviePageResponse result = movieService.searchMovies(
                                " Matrix ", " Action ", 1999, 0, 10, "title", "ASC");

                assertEquals(0, result.getPage());
                assertEquals(10, result.getSize());
                assertEquals(1L, result.getTotalElements());

                assertEquals(2, result.getContent().size());

                assertEquals("movie-001", result.getContent().get(0).getId());
                assertEquals(
                                List.of("Action", "Sci-Fi"),
                                result.getContent().get(0).getGenres());

                verify(movieRepository).searchMovies(
                                "Matrix", "Action", 1999, "title", "ASC", 0, 10);
                verify(movieRepository).countMovies("Matrix", "Action", 1999);
        }

        @Test
        void searchMoviesShouldRejectNegativePage() {
                assertThrows(
                                IllegalArgumentException.class,
                                () -> movieService.searchMovies(
                                                null, null, null, -1, 20, "title", "ASC"));

                verifyNoInteractions(movieRepository);
        }

        @Test
        void searchMoviesShouldRejectPageAboveMaximum() {
                assertThrows(
                                IllegalArgumentException.class,
                                () -> movieService.searchMovies(
                                                null, null, null, 100_001, 20, "title", "ASC"));

                verifyNoInteractions(movieRepository);
        }

        @Test
        void searchMoviesShouldAllowMaximumPageWithoutOverflow() {
                when(movieRepository.searchMovies(
                                null, null, null, "title", "ASC", 10_000_000, 100))
                                .thenReturn(List.of());

                when(movieRepository.countMovies(null, null, null))
                                .thenReturn(0L);

                MoviePageResponse result = movieService.searchMovies(
                                null, null, null, 100_000, 100, "title", "ASC");

                assertEquals(100_000, result.getPage());
                verify(movieRepository).searchMovies(
                                null, null, null, "title", "ASC", 10_000_000, 100);
        }

        @Test
        void searchMoviesShouldRejectInvalidPageSize() {
                assertThrows(
                                IllegalArgumentException.class,
                                () -> movieService.searchMovies(
                                                null, null, null, 0, 0, "title", "ASC"));

                assertThrows(
                                IllegalArgumentException.class,
                                () -> movieService.searchMovies(
                                                null, null, null, 0, 101, "title", "ASC"));

                verifyNoInteractions(movieRepository);
        }

        @Test
        void searchMoviesShouldRejectInvalidYear() {
                assertThrows(
                                IllegalArgumentException.class,
                                () -> movieService.searchMovies(
                                                null, null, 1887, 0, 20, "title", "ASC"));

                assertThrows(
                                IllegalArgumentException.class,
                                () -> movieService.searchMovies(
                                                null, null, 2101, 0, 20, "title", "ASC"));

                verifyNoInteractions(movieRepository);
        }

        @Test
        void searchMoviesShouldRejectInvalidSortField() {
                assertThrows(
                                IllegalArgumentException.class,
                                () -> movieService.searchMovies(
                                                null, null, null, 0, 20, "rating", "ASC"));

                verifyNoInteractions(movieRepository);
        }

        @Test
        void searchMoviesShouldRejectInvalidSortDirection() {
                assertThrows(
                                IllegalArgumentException.class,
                                () -> movieService.searchMovies(
                                                null, null, null, 0, 20, "title", "SIDEWAYS"));

                verifyNoInteractions(movieRepository);
        }

        @Test
        void getAllGenresShouldReturnGenreNamesFromRepository() {
                List<String> genres = List.of("Action", "Comedy", "Drama", "Sci-Fi");
                when(genreRepository.findAllGenreNames()).thenReturn(genres);

                List<String> result = movieService.getAllGenres();

                assertEquals(genres, result);
                verify(genreRepository).findAllGenreNames();
                verifyNoInteractions(movieRepository);
        }

        @Test
        void getAllGenresShouldReturnEmptyListWhenNoGenresExist() {
                when(genreRepository.findAllGenreNames()).thenReturn(List.of());

                List<String> result = movieService.getAllGenres();

                assertTrue(result.isEmpty());
                verify(genreRepository).findAllGenreNames();
                verifyNoInteractions(movieRepository);
        }

        @Test
        void deleteMovieShouldDeleteMovieWithRelationships() {
                when(movieRepository.existsById("movie-001")).thenReturn(true);

                movieService.deleteMovie("movie-001");

                verify(movieRepository).existsById("movie-001");
                verify(movieRepository).deleteWithRelationships("movie-001");
        }

        @Test
        void deleteMovieShouldThrowWhenMovieDoesNotExist() {
                when(movieRepository.existsById("missing")).thenReturn(false);

                assertThrows(
                                MovieNotFoundException.class,
                                () -> movieService.deleteMovie("missing"));

                verify(movieRepository, never()).deleteWithRelationships(anyString());
        }

        @Test
        void getMovieDetailsShouldBuildResponseWithDistinctGenres() {
                List<MovieDetailsRecord> records = List.of(
                                new MovieDetailsRecord(
                                                "movie-001", "The Matrix", 1999,
                                                "Action", 4.8, 100L, 5, true, POSTER),
                                new MovieDetailsRecord(
                                                "movie-001", "The Matrix", 1999,
                                                "Sci-Fi", 4.8, 100L, 5, true, POSTER),
                                new MovieDetailsRecord(
                                                "movie-001", "The Matrix", 1999,
                                                "Action", 4.8, 100L, 5, true, POSTER));

                when(movieRepository.findMovieDetails("movie-001", "user-001"))
                                .thenReturn(records);

                MovieDetailsResponse result = movieService.getMovieDetails("movie-001", "user-001");

                assertEquals("movie-001", result.getId());
                assertEquals("The Matrix", result.getTitle());
                assertEquals(1999, result.getReleaseYear());
                assertEquals(4.8, result.getAverageRating());
                assertEquals(100L, result.getRatingCount());
                assertEquals(5, result.getMyRating());
                assertTrue(result.isInWatchlist());
                assertEquals(POSTER, result.getPosterUrl());
                assertEquals(2, result.getGenres().size());
                assertTrue(result.getGenres().containsAll(
                                List.of("Action", "Sci-Fi")));

                verify(movieRepository).findMovieDetails("movie-001", "user-001");
        }

        @Test
        void getMovieDetailsShouldThrowWhenMovieDoesNotExist() {
                when(movieRepository.findMovieDetails("missing", null))
                                .thenReturn(List.of());

                assertThrows(
                                MovieNotFoundException.class,
                                () -> movieService.getMovieDetails("missing", null));
        }

        @Test
        void getWatchlistShouldGroupGenresForEachMovie() {
                when(movieRepository.existsUserById("user-001")).thenReturn(true);

                when(movieRepository.findWatchlistMovies("user-001")).thenReturn(List.of(
                                new MovieSearchRecord(
                                                "movie-001", "The Matrix", 1999,
                                                "Action", 4.8, 100L, null),
                                new MovieSearchRecord(
                                                "movie-001", "The Matrix", 1999,
                                                "Sci-Fi", 4.8, 100L, null),
                                new MovieSearchRecord(
                                                "movie-002", "Inception", 2010,
                                                "Sci-Fi", 4.6, 80L, null)));

                var result = movieService.getWatchlist("user-001");

                assertEquals(2, result.size());
                assertEquals("movie-001", result.get(0).getId());
                assertEquals(List.of("Action", "Sci-Fi"),
                                result.get(0).getGenres());
                assertEquals("movie-002", result.get(1).getId());

                verify(movieRepository).existsUserById("user-001");
                verify(movieRepository).findWatchlistMovies("user-001");
        }

        @Test
        void getWatchlistShouldRejectUnknownUser() {
                when(movieRepository.existsUserById("missing-user"))
                                .thenReturn(false);

                assertThrows(
                                UserNotFoundException.class,
                                () -> movieService.getWatchlist("missing-user"));

                verify(movieRepository, never()).findWatchlistMovies(anyString());
        }

        @Test
        void addToWatchlistShouldAddMovieForExistingUser() {
                when(movieRepository.existsUserById("user-001")).thenReturn(true);
                when(movieRepository.existsById("movie-001")).thenReturn(true);

                movieService.addToWatchlist("user-001", "movie-001");

                verify(movieRepository).addToWatchlist("user-001", "movie-001");
        }

        @Test
        void addToWatchlistShouldRejectUnknownUser() {
                when(movieRepository.existsUserById("missing-user"))
                                .thenReturn(false);

                assertThrows(
                                UserNotFoundException.class,
                                () -> movieService.addToWatchlist(
                                                "missing-user", "movie-001"));

                verify(movieRepository, never()).addToWatchlist(anyString(), anyString());
        }

        @Test
        void addToWatchlistShouldRejectUnknownMovie() {
                when(movieRepository.existsUserById("user-001")).thenReturn(true);
                when(movieRepository.existsById("missing-movie")).thenReturn(false);

                assertThrows(
                                MovieNotFoundException.class,
                                () -> movieService.addToWatchlist(
                                                "user-001", "missing-movie"));

                verify(movieRepository, never()).addToWatchlist(anyString(), anyString());
        }

        @Test
        void removeFromWatchlistShouldRemoveRelationship() {
                when(movieRepository.existsUserById("user-001")).thenReturn(true);
                when(movieRepository.existsById("movie-001")).thenReturn(true);

                movieService.removeFromWatchlist("user-001", "movie-001");

                verify(movieRepository).removeFromWatchlist("user-001", "movie-001");
        }

        @Test
        void watchlistOperationsShouldRejectBlankUserId() {
                assertThrows(
                                IllegalArgumentException.class,
                                () -> movieService.getWatchlist(" "));

                assertThrows(
                                IllegalArgumentException.class,
                                () -> movieService.addToWatchlist(" ", "movie-001"));

                verifyNoInteractions(movieRepository);
        }
}
