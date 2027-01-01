//! Off unless an OTLP endpoint is set. Spans carry no headers, queries, bodies, or SQL values.

use std::env;
use std::time::Duration;

use anyhow::Result;
use axum::extract::{MatchedPath, Request};
use axum::middleware::Next;
use axum::response::Response;
use opentelemetry::context::FutureExt;
use opentelemetry::trace::{TraceContextExt, TracerProvider};
use opentelemetry::{Context, KeyValue, global};
use opentelemetry_http::HeaderExtractor;
use opentelemetry_otlp::{OTEL_EXPORTER_OTLP_ENDPOINT, OTEL_EXPORTER_OTLP_TRACES_ENDPOINT};
use opentelemetry_sdk::Resource;
use opentelemetry_sdk::propagation::TraceContextPropagator;
use opentelemetry_sdk::resource::{EnvResourceDetector, TelemetryResourceDetector};
use opentelemetry_sdk::trace::SdkTracerProvider;
use tracing::field::Empty;
use tracing::{Level, Span, Subscriber};
use tracing_opentelemetry::OpenTelemetrySpanExt;
use tracing_subscriber::Layer;
use tracing_subscriber::filter::filter_fn;
use tracing_subscriber::registry::LookupSpan;

// Of the S3 client's own spans, only those for whole operations
const SOURCES: [&str; 3] = ["redoost_api", "aws_sdk_s3::operation", "reqwest_tracing"];

/// Configured by the standard OTEL_* variables; None when they set no endpoint.
pub fn from_env(version: &str) -> Result<Option<SdkTracerProvider>> {
    let endpoints = [
        OTEL_EXPORTER_OTLP_TRACES_ENDPOINT,
        OTEL_EXPORTER_OTLP_ENDPOINT,
    ];
    // The exporter would otherwise fall back to localhost
    if endpoints.iter().all(|name| variable(name).is_none()) {
        return Ok(None);
    }
    let mut resource = Resource::builder_empty()
        .with_service_name("redoost-api")
        .with_attribute(KeyValue::new("service.version", version.to_owned()))
        .with_detector(Box::new(TelemetryResourceDetector))
        .with_detector(Box::new(EnvResourceDetector::new()));
    if let Some(name) = variable("OTEL_SERVICE_NAME") {
        resource = resource.with_service_name(name);
    }
    let exporter = opentelemetry_otlp::SpanExporter::builder()
        .with_http()
        .build()?;
    let provider = SdkTracerProvider::builder()
        .with_resource(resource.build())
        .with_batch_exporter(exporter)
        .build();
    Ok(Some(provider))
}

fn variable(name: &str) -> Option<String> {
    env::var(name).ok().filter(|value| !value.is_empty())
}

/// Sends spans to the provider, and makes it the one sqlx-otel uses.
pub fn layer<S>(provider: &SdkTracerProvider) -> impl Layer<S> + use<S>
where
    S: Subscriber + for<'span> LookupSpan<'span> + Send + Sync,
{
    global::set_tracer_provider(provider.clone());
    global::set_text_map_propagator(TraceContextPropagator::new());
    let filter = filter_fn(|metadata| {
        metadata.is_span()
            && SOURCES
                .iter()
                .any(|source| metadata.target().starts_with(source))
    });
    tracing_opentelemetry::layer()
        .with_tracer(provider.tracer("redoost-api"))
        .with_location(false)
        .with_threads(false)
        .with_target(false)
        .with_tracked_inactivity(false)
        .with_filter(filter.with_max_level_hint(Level::DEBUG))
}

/// Health checks come every few seconds, so neither they nor their queries are traced.
pub async fn skip_health_checks(request: Request, next: Next) -> Response {
    if request.uri().path() != "/health" {
        return next.run(request).await;
    }
    let untraced = Context::current().with_telemetry_suppressed();
    next.run(request).with_context(untraced).await
}

/// The request's path for logs and spans: without the query, and with the route in place of sign-in links, as both can hold secrets.
pub fn safe_path(request: &Request) -> &str {
    match request.extensions().get::<MatchedPath>() {
        Some(route) if route.as_str().contains("{login_id}") => route.as_str(),
        _ => request.uri().path(),
    }
}

pub fn request_span(request: &Request) -> Span {
    // Clients can make up methods, which would each be a span name of their own
    let method = match request.method().as_str() {
        known @ ("GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE" | "OPTIONS") => known,
        _ => "_OTHER",
    };
    let route = request.extensions().get::<MatchedPath>();
    let route = route.map(MatchedPath::as_str);
    let name = match (method, route) {
        ("_OTHER", _) => "HTTP".to_owned(),
        (method, Some(route)) => format!("{method} {route}"),
        (method, None) => method.to_owned(),
    };
    // Below the default log level, so it isn't put before lines logged as text
    let span = tracing::debug_span!(
        "request",
        otel.name = name,
        otel.kind = "server",
        otel.status_code = Empty,
        http.request.method = method,
        http.route = route,
        http.response.status_code = Empty,
        url.path = safe_path(request),
        url.scheme = "http",
        error.type = Empty,
    );
    let caller = global::get_text_map_propagator(|propagator| {
        propagator.extract(&HeaderExtractor(request.headers()))
    });
    // Fails only when tracing is off
    let _ = span.set_parent(caller);
    span
}

pub fn record_response<B>(response: &axum::http::Response<B>, _: Duration, span: &Span) {
    let status = response.status();
    span.record("http.response.status_code", i64::from(status.as_u16()));
    if status.is_server_error() {
        span.record("otel.status_code", "ERROR");
        span.record("error.type", status.as_str());
    }
}

/// The current request's trace, if it's being exported.
pub fn trace_id() -> Option<String> {
    let context = Context::current();
    let span = context.span();
    let span = span.span_context();
    span.is_sampled().then(|| span.trace_id().to_string())
}
