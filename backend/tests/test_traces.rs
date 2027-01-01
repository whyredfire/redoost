mod common;

use axum::Router;
use axum::http::{HeaderMap, StatusCode};
use axum::routing::post;
use common::{ANONYMOUS, FakeProvider, TestApp, digest, remove_env, set_env, sign_in, unreachable};
use opentelemetry::trace::{SpanKind, Status};
use opentelemetry_sdk::trace::{InMemorySpanExporter, SdkTracerProvider, SpanData};
use redoost_api::logs::{LogFormat, subscriber};
use redoost_api::traces;
use reqwest::Method;
use serde_json::{Value, json};
use tokio::sync::mpsc;
use tracing::Level;
use tracing::subscriber::DefaultGuard;

struct Traces(InMemorySpanExporter);

impl Traces {
    // Started after the app, whose lock keeps other tests from replacing the global tracer
    fn collect() -> (Traces, DefaultGuard) {
        let exporter = InMemorySpanExporter::default();
        let provider = SdkTracerProvider::builder()
            .with_simple_exporter(exporter.clone())
            .build();
        let subscriber = subscriber(LogFormat::Json, Level::INFO, std::io::sink, Some(&provider));
        let guard = tracing::subscriber::set_default(subscriber);
        (Traces(exporter), guard)
    }

    fn spans(&self) -> Vec<SpanData> {
        self.0.get_finished_spans().unwrap()
    }

    fn servers(&self) -> Vec<SpanData> {
        let mut spans = self.spans();
        spans.retain(|span| span.span_kind == SpanKind::Server);
        spans
    }

    fn named(&self, name: &str) -> Vec<SpanData> {
        let mut spans = self.spans();
        spans.retain(|span| span.name == name);
        spans
    }
}

fn attributes(span: &SpanData) -> Value {
    span.attributes
        .iter()
        .map(|pair| {
            let value = match &pair.value {
                opentelemetry::Value::I64(number) => json!(number),
                other => json!(other.as_str()),
            };
            (pair.key.to_string(), value)
        })
        .collect()
}

fn manifest(content: &[u8]) -> Value {
    json!({"files": [{"path": "index.html", "size": content.len(), "sha256": digest(content)}]})
}

#[tokio::test]
async fn requests_are_named_by_route() {
    let app = TestApp::start().await;
    let token = app.new_token().await;
    let (traces, _guard) = Traces::collect();
    app.get("/api/deployments/brave-otter-1a2b", &token).await;
    app.get("/nothing/here", ANONYMOUS).await;

    let servers = traces.servers();
    assert_eq!(servers[0].name, "GET /api/deployments/{slug}");
    assert_eq!(servers[0].status, Status::Unset);
    assert_eq!(
        attributes(&servers[0]),
        json!({
            "http.request.method": "GET",
            "http.route": "/api/deployments/{slug}",
            "http.response.status_code": 404,
            "url.path": "/api/deployments/brave-otter-1a2b",
            "url.scheme": "http",
        })
    );
    assert_eq!(servers[1].name, "GET");

    let queries = traces.named("SELECT deployment");
    assert_eq!(queries.len(), 1);
    assert_eq!(queries[0].span_kind, SpanKind::Client);
    assert_eq!(queries[0].parent_span_id, servers[0].span_context.span_id());
    let query = attributes(&queries[0]);
    assert_eq!(query["db.system.name"], "postgresql");
    assert_eq!(
        query["db.query.text"],
        "SELECT * FROM deployment WHERE slug = $1"
    );
}

#[tokio::test]
async fn publishing_shows_its_steps() {
    let app = TestApp::start().await;
    let token = app.new_token().await;
    let manifest = manifest(b"hello");
    let site = app
        .post("/api/deployments", &token, manifest.clone())
        .await
        .body;
    app.upload(&site, "index.html", b"hello").await;
    let (traces, _guard) = Traces::collect();
    let slug = site["slug"].as_str().unwrap();
    let path = format!("/api/deployments/{slug}/complete");
    assert_eq!(app.post(&path, &token, manifest).await.status, 200);

    let server = &traces.servers()[0];
    assert_eq!(server.name, "POST /api/deployments/{slug}/complete");
    let trace = server.span_context.trace_id();
    assert!(
        traces
            .spans()
            .iter()
            .all(|span| span.span_context.trace_id() == trace)
    );
    let checked = &traces.named("Check stored files")[0];
    assert_eq!(attributes(checked), json!({"redoost.files": 1}));
    let head = &traces.named("S3.HeadObject")[0];
    assert_eq!(head.parent_span_id, checked.span_context.span_id());
    assert_eq!(attributes(head)["rpc.method"], "HeadObject");
    assert_eq!(traces.named("INSERT version").len(), 1);
}

#[tokio::test]
async fn failures_are_errors() {
    let app = TestApp::start().await;
    let token = app.new_token().await;
    sqlx::query("ALTER TABLE deployment RENAME TO gone")
        .execute(&app.db)
        .await
        .unwrap();
    let (traces, _guard) = Traces::collect();
    app.get("/api/deployments", &token).await;

    let server = &traces.servers()[0];
    assert!(matches!(server.status, Status::Error { .. }));
    assert_eq!(attributes(server)["http.response.status_code"], 500);
    assert_eq!(attributes(server)["error.type"], "500");
    let query = &traces.named("SELECT deployment")[0];
    assert!(matches!(query.status, Status::Error { .. }));
}

#[tokio::test]
async fn health_checks_are_not_traced() {
    let mut app = TestApp::start().await;
    let (traces, _guard) = Traces::collect();
    assert_eq!(app.get("/health", ANONYMOUS).await.status, 200);
    app.reconfigure(|settings| settings.s3_endpoint = unreachable())
        .await;
    assert_eq!(app.get("/health", ANONYMOUS).await.status, 503);

    assert!(traces.spans().is_empty());
}

#[tokio::test]
async fn traces_continue_from_the_caller() {
    let app = TestApp::start().await;
    let (traces, _guard) = Traces::collect();
    app.http
        .get(format!("{}/api/version", app.url))
        .header(
            "traceparent",
            "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01",
        )
        .send()
        .await
        .unwrap();

    let server = &traces.servers()[0];
    assert_eq!(
        server.span_context.trace_id().to_string(),
        "0af7651916cd43dd8448eb211c80319c"
    );
    assert_eq!(server.parent_span_id.to_string(), "b7ad6b7169203331");
}

#[tokio::test]
async fn spans_hold_no_private_data() {
    let provider = FakeProvider::start().await;
    let app = TestApp::start_with(|settings| provider.configure(settings)).await;
    let (traces, _guard) = Traces::collect();

    let token = sign_in(&app).await.body["token"].clone();
    let token = token.as_str().unwrap();
    let mut site = manifest(b"hello");
    site["password"] = json!("correct horse");
    site["description"] = json!("quarterly numbers");
    let site = app.post("/api/deployments", token, site).await.body;
    let slug = site["slug"].as_str().unwrap();
    app.upload(&site, "index.html", b"hello").await;
    let complete = format!("/api/deployments/{slug}/complete");
    app.post(&complete, token, manifest(b"hello")).await;
    let sign_in_link = app.post("/api/auth/cli", ANONYMOUS, Value::Null).await.body;
    let id = sign_in_link["id"].as_str().unwrap();
    app.post(&format!("/api/auth/cli/{id}"), token, Value::Null)
        .await;
    app.request(
        Method::GET,
        "/api/admin/users?q=grace@example.com",
        token,
        Value::Null,
    )
    .await;
    app.http
        .get(format!("{}/internal/sites/{slug}", app.url))
        .basic_auth("me", Some("wrong horse"))
        .header("cookie", "redoost_site=biscuit")
        .header("x-site-pass", "biscuit")
        .send()
        .await
        .unwrap();

    let calls = traces.spans();
    let calls: Vec<_> = calls
        .iter()
        .filter(|span| attributes(span)["http.request.method"].is_string())
        .filter(|span| span.span_kind == SpanKind::Client)
        .collect();
    assert_eq!(calls.len(), 3);
    assert!(
        calls
            .iter()
            .all(|span| span.name == "GET" || span.name == "POST")
    );
    assert_eq!(attributes(calls[0])["server.address"], "127.0.0.1");
    assert_eq!(attributes(calls[0])["http.response.status_code"], "200");

    assert_eq!(traces.named("Hash password").len(), 1);
    assert_eq!(traces.named("Check password").len(), 1);

    let spans = format!("{:?}", traces.spans());
    let signature = site["uploads"][0]["fields"]["x-amz-signature"].as_str();
    for private in [
        token,
        id,
        sign_in_link["secret"].as_str().unwrap(),
        signature.unwrap(),
        "ada@example.com",
        "grace@example.com",
        "client-secret",
        "verifier",
        "horse",
        "biscuit",
        "quarterly",
        "$argon2",
        "AWS4-HMAC-SHA256",
    ] {
        assert!(!spans.contains(private), "{private}");
    }
}

// The exporter waits on a thread of its own, so the collector needs one too
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn exports_once_an_endpoint_is_set() {
    let _serial = common::serial().await;
    for name in [
        "OTEL_EXPORTER_OTLP_TRACES_ENDPOINT",
        "OTEL_EXPORTER_OTLP_ENDPOINT",
    ] {
        remove_env(name);
    }
    assert!(traces::from_env("1.2.3").unwrap().is_none());
    set_env("OTEL_EXPORTER_OTLP_TRACES_ENDPOINT", "");
    assert!(traces::from_env("1.2.3").unwrap().is_none());

    let (sender, mut received) = mpsc::unbounded_channel();
    let collector = Router::new().route(
        "/insert/v1/traces",
        post(async move |headers: HeaderMap, body: axum::body::Bytes| {
            sender.send((headers, body)).unwrap();
            StatusCode::OK
        }),
    );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    tokio::spawn(async move { axum::serve(listener, collector).await.unwrap() });
    set_env(
        "OTEL_EXPORTER_OTLP_TRACES_ENDPOINT",
        &format!("http://{address}/insert/v1/traces"),
    );
    let provider = traces::from_env("1.2.3").unwrap().unwrap();
    remove_env("OTEL_EXPORTER_OTLP_TRACES_ENDPOINT");
    {
        use opentelemetry::trace::{Tracer, TracerProvider};
        provider.tracer("test").start("A step");
    }
    provider.shutdown().unwrap();

    let (headers, body) = received.recv().await.unwrap();
    assert_eq!(headers["content-type"], "application/x-protobuf");
    let body = String::from_utf8_lossy(&body);
    for expected in ["A step", "redoost-api", "service.version", "1.2.3"] {
        assert!(body.contains(expected), "{expected}");
    }
}
