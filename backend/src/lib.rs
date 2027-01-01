pub mod admin;
pub mod auth;
pub mod cleanup;
pub mod config;
pub mod db;
pub mod deployments;
pub mod error;
pub mod github;
pub mod logs;
pub mod models;
pub mod oidc;
pub mod passwords;
pub mod setup_bucket;
pub mod sites;
pub mod storage;
pub mod traces;

use std::sync::Arc;

use anyhow::Result;
use axum::body::Body;
use axum::extract::{DefaultBodyLimit, Request, State};
use axum::http::StatusCode;
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use serde_json::{Value, json};
use sqlx::PgPool;
use sqlx::postgres::PgPoolOptions;
use sqlx_otel::PoolBuilder;
use tokio::sync::OnceCell;
use tower_http::trace::TraceLayer;

use crate::config::Settings;
use crate::error::ApiError;
use crate::logs::Cause;
use crate::oidc::OidcMetadata;
use crate::storage::Storage;

// Bodies are read before authenticating, so anyone could send a huge one; the largest real manifests are a few MiB
pub const MAX_BODY_SIZE: usize = 8 * 1024 * 1024;

#[derive(Clone)]
pub struct AppState {
    pub db: db::Pool,
    pub settings: Arc<Settings>,
    pub storage: Storage,
    /// The sign-in provider's configuration, read on first use
    oidc_metadata: Arc<OnceCell<OidcMetadata>>,
}

impl AppState {
    pub fn new(settings: Settings) -> Result<AppState> {
        // Connects on first use, so the API starts while Postgres is still coming up
        let db = PgPoolOptions::new().connect_lazy(&settings.database_url)?;
        Ok(AppState {
            db: PoolBuilder::from(db).build(),
            storage: Storage::new(&settings),
            settings: Arc::new(settings),
            oidc_metadata: Arc::default(),
        })
    }
}

pub fn app(state: AppState) -> Router {
    Router::new()
        .merge(admin::router())
        .merge(auth::router(&state.settings))
        .merge(deployments::router())
        .merge(sites::router())
        .route("/health", get(health))
        .route("/api/version", get(read_version))
        .fallback(|| async { ApiError::new(StatusCode::NOT_FOUND, "No such route") })
        .method_not_allowed_fallback(|| async {
            ApiError::new(
                StatusCode::METHOD_NOT_ALLOWED,
                "This route takes another method",
            )
        })
        .layer(DefaultBodyLimit::disable())
        .layer(middleware::from_fn(limit_body_size))
        .layer(middleware::from_fn(logs::log_request))
        .layer(
            TraceLayer::new_for_http()
                .make_span_with(traces::request_span)
                .on_response(traces::record_response)
                // These only log, which log_request does already
                .on_request(())
                .on_body_chunk(())
                .on_eos(())
                .on_failure(()),
        )
        .layer(middleware::from_fn(traces::skip_health_checks))
        .with_state(state)
}

/// Replicas can all run it at once, as each waits for the others' lock.
pub async fn migrate(db: &PgPool) -> Result<()> {
    sqlx::migrate!().run(db).await?;
    Ok(())
}

async fn limit_body_size(request: Request, next: Next) -> Response {
    let (parts, body) = request.into_parts();
    let Ok(body) = axum::body::to_bytes(body, MAX_BODY_SIZE).await else {
        return ApiError::new(StatusCode::PAYLOAD_TOO_LARGE, "Request body is too large")
            .into_response();
    };
    next.run(Request::from_parts(parts, Body::from(body))).await
}

/// The version looks like 0.6.1-3-g1a2b3c4.
async fn health(State(state): State<AppState>) -> impl IntoResponse {
    let database = async {
        sqlx::query("SELECT 1")
            .execute(&state.db)
            .await
            .map_err(anyhow::Error::from)
    };
    let (status, health, cause) = match tokio::try_join!(database, state.storage.check()) {
        Ok(_) => (StatusCode::OK, "ok", None),
        Err(error) => (
            StatusCode::SERVICE_UNAVAILABLE,
            "unavailable",
            Some(Cause::of(&error)),
        ),
    };
    (
        status,
        cause,
        Json(json!({"status": health, "version": state.settings.version})),
    )
}

// The dashboard's origin only forwards /api, which is where the CLI looks
async fn read_version(State(state): State<AppState>) -> Json<Value> {
    Json(json!({"version": state.settings.version}))
}
