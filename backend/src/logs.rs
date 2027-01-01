use std::time::Instant;

use axum::extract::{Extension, Request};
use axum::http::HeaderValue;
use axum::middleware::Next;
use axum::response::Response;
use opentelemetry_sdk::trace::SdkTracerProvider;
use tracing::level_filters::LevelFilter;
use tracing::{Level, Subscriber};
use tracing_subscriber::fmt::MakeWriter;
use tracing_subscriber::prelude::*;
use uuid::Uuid;

use crate::traces;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum LogFormat {
    /// An object per line, for log collectors
    Json,
    /// For people, in development
    Text,
}

/// Why a request failed, sent along with its response for the request's log line.
#[derive(Clone)]
pub struct Cause(String);

impl Cause {
    pub fn of(error: &anyhow::Error) -> Extension<Cause> {
        Extension(Cause(format!("{error:#}")))
    }
}

pub fn subscriber(
    format: LogFormat,
    level: Level,
    writer: impl for<'w> MakeWriter<'w> + Send + Sync + 'static,
    tracer: Option<&SdkTracerProvider>,
) -> Box<dyn Subscriber + Send + Sync> {
    let lines = tracing_subscriber::fmt::layer().with_writer(writer);
    let lines = match format {
        LogFormat::Json => lines
            .json()
            .flatten_event(true)
            .with_current_span(false)
            .with_span_list(false)
            .boxed(),
        LogFormat::Text => lines.boxed(),
    };
    Box::new(
        tracing_subscriber::registry()
            .with(lines.with_filter(LevelFilter::from_level(level)))
            .with(tracer.map(traces::layer)),
    )
}

pub async fn log_request(request: Request, next: Next) -> Response {
    let started = Instant::now();
    let method = request.method().clone();
    let path = traces::safe_path(&request).to_owned();
    let trace_id = traces::trace_id();
    let request_id = Uuid::new_v4().to_string();
    let mut response = next.run(request).await;
    let status = response.status();
    let duration_ms = started.elapsed().as_micros() as f64 / 1000.0;
    if status.is_server_error() {
        let error = response.extensions().get::<Cause>();
        let error = error.map(|cause| cause.0.as_str());
        tracing::error!(%method, path, status = status.as_u16(), duration_ms, request_id, trace_id, error, "Handled request");
    } else if path != "/health" {
        // Health checks come every few seconds and would drown out the rest
        tracing::info!(%method, path, status = status.as_u16(), duration_ms, request_id, trace_id, "Handled request");
    }
    let request_id = HeaderValue::try_from(request_id).expect("UUIDs are valid headers");
    response.headers_mut().insert("x-request-id", request_id);
    response
}
