use std::fmt::Display;

use axum::Json;
use axum::http::{StatusCode, header};
use axum::response::{IntoResponse, Response};
use serde::de::DeserializeOwned;
use serde_json::error::Category;
use serde_json::json;

/// What a request failed with. Every response body is {"error": "message"}, which the
/// dashboard and CLI show as it is.
#[derive(Debug)]
pub enum ApiError {
    Http(StatusCode, String),
    /// A 401 that tells clients to send a bearer token
    Unauthorized(&'static str),
    /// Anything unexpected, like Postgres or S3 failing
    Internal(anyhow::Error),
}

pub type ApiResult<T> = Result<T, ApiError>;

impl ApiError {
    pub fn new(status: StatusCode, message: impl Into<String>) -> ApiError {
        ApiError::Http(status, message.into())
    }

    /// A request with a field that's wrong, like `files[0].path: must be relative`.
    pub fn invalid(field: impl Display, message: impl Display) -> ApiError {
        ApiError::Http(
            StatusCode::UNPROCESSABLE_ENTITY,
            format!("{field}: {message}"),
        )
    }
}

fn body(message: &str) -> Json<serde_json::Value> {
    Json(json!({"error": message}))
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        match self {
            ApiError::Http(status, message) => (status, body(&message)).into_response(),
            ApiError::Unauthorized(message) => (
                StatusCode::UNAUTHORIZED,
                [(header::WWW_AUTHENTICATE, "Bearer")],
                body(message),
            )
                .into_response(),
            ApiError::Internal(error) => {
                tracing::error!("{error:#}");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    body("Internal server error"),
                )
                    .into_response()
            }
        }
    }
}

impl<E: Into<anyhow::Error>> From<E> for ApiError {
    fn from(error: E) -> ApiError {
        ApiError::Internal(error.into())
    }
}

/// Reads a JSON body, as axum's Json extractor would: 400 when it isn't JSON, 422
/// when it is but doesn't fit. Handlers call it once they've authenticated.
pub fn parse_body<T: DeserializeOwned>(body: &[u8]) -> ApiResult<T> {
    serde_json::from_slice(body).map_err(|error| {
        let status = match error.classify() {
            Category::Data => StatusCode::UNPROCESSABLE_ENTITY,
            Category::Io | Category::Syntax | Category::Eof => StatusCode::BAD_REQUEST,
        };
        ApiError::new(status, error.to_string())
    })
}
