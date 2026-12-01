package com.neo4flix.recommendationservice.common.exception;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log =
            LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ProblemDetail> handleResponseStatus(
            ResponseStatusException ex,
            HttpServletRequest request) {

        HttpStatusCode status = ex.getStatusCode();

        ProblemDetail problem = createProblem(
                status,
                ex.getReason() != null
                        ? ex.getReason()
                        : "Request could not be processed",
                request
        );

        return ResponseEntity.status(status).body(problem);
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException ex,
            HttpHeaders headers,
            HttpStatusCode status,
            WebRequest request) {

        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.BAD_REQUEST,
                "One or more fields have invalid values"
        );

        problem.setTitle("Invalid Request");

        problem.setProperty(
                "errors",
                ex.getBindingResult()
                        .getFieldErrors()
                        .stream()
                        .map(error -> error.getField() + ": "
                                + error.getDefaultMessage())
                        .toList()
        );

        addPath(problem, request);

        return handleExceptionInternal(
                ex,
                problem,
                headers,
                HttpStatus.BAD_REQUEST,
                request
        );
    }

    @ExceptionHandler({
            IllegalArgumentException.class,
            ConstraintViolationException.class
    })
    public ResponseEntity<ProblemDetail> handleBadRequest(
            Exception ex,
            HttpServletRequest request) {

        return ResponseEntity.badRequest().body(
                createProblem(
                        HttpStatus.BAD_REQUEST,
                        "Invalid request",
                        request
                )
        );
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ProblemDetail> handleUnexpected(
            Exception ex,
            HttpServletRequest request) {

        log.error("Unexpected recommendation-service error", ex);

        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(
                createProblem(
                        HttpStatus.INTERNAL_SERVER_ERROR,
                        "An unexpected error occurred",
                        request
                )
        );
    }

    private ProblemDetail createProblem(
            HttpStatusCode status,
            String detail,
            HttpServletRequest request) {

        ProblemDetail problem =
                ProblemDetail.forStatusAndDetail(status, detail);

        problem.setTitle(resolveTitle(status));
        problem.setProperty("path", request.getRequestURI());

        return problem;
    }

    private void addPath(
            ProblemDetail problem,
            WebRequest request) {

        if (request instanceof ServletWebRequest servletRequest) {
            problem.setProperty(
                    "path",
                    servletRequest.getRequest().getRequestURI()
            );
        }
    }

    private String resolveTitle(HttpStatusCode status) {
        if (status.value() == 400) return "Invalid Request";
        if (status.value() == 401) return "Unauthorized";
        if (status.value() == 403) return "Forbidden";
        if (status.value() == 404) return "Not Found";
        if (status.value() == 405) return "Method Not Allowed";
        if (status.value() == 409) return "Conflict";
        if (status.value() == 415) return "Unsupported Media Type";
        if (status.value() == 500) return "Internal Server Error";
        if (status.value() == 503) return "Service Unavailable";

        return "Request Error";
    }
}
