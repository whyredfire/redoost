mod common;

use std::io::{self, Write};
use std::sync::{Arc, Mutex};

use common::{ANONYMOUS, TestApp, unreachable};
use opentelemetry_sdk::trace::{InMemorySpanExporter, SdkTracerProvider};
use redoost_api::logs::{LogFormat, subscriber};
use reqwest::Method;
use serde_json::{Value, json};
use tracing::Level;
use tracing::subscriber::DefaultGuard;

#[derive(Clone, Default)]
struct Logs(Arc<Mutex<Vec<u8>>>);

impl Write for Logs {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.0.lock().unwrap().write(bytes)
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

impl Logs {
    // The test's server runs on the test's own thread, so this sees its logs and no other test's
    fn collect(format: LogFormat, level: Level) -> (Logs, DefaultGuard) {
        Logs::collect_traced(format, level, None)
    }

    fn collect_traced(
        format: LogFormat,
        level: Level,
        traces: Option<&SdkTracerProvider>,
    ) -> (Logs, DefaultGuard) {
        let logs = Logs::default();
        let writer = logs.clone();
        let subscriber = subscriber(format, level, move || writer.clone(), traces);
        (logs, tracing::subscriber::set_default(subscriber))
    }

    fn text(&self) -> String {
        String::from_utf8(self.0.lock().unwrap().clone()).unwrap()
    }

    fn lines(&self) -> Vec<Value> {
        self.text()
            .lines()
            .map(|line| serde_json::from_str(line).unwrap())
            .collect()
    }

    fn requests(&self) -> Vec<Value> {
        let mut lines = self.lines();
        lines.retain(|line| line["message"] == "Handled request");
        lines
    }
}

#[tokio::test]
async fn requests_are_flat_json_lines() {
    let app = TestApp::start().await;
    let (logs, _guard) = Logs::collect(LogFormat::Json, Level::INFO);
    let first = app.get("/api/version?token=hunter2", ANONYMOUS).await;
    app.get("/api/nothing", "sekrit").await;

    let requests = logs.requests();
    assert_eq!(requests.len(), 2);
    let line = &requests[0];
    assert_eq!(line["level"], "INFO");
    assert_eq!(line["method"], "GET");
    assert_eq!(line["path"], "/api/version");
    assert_eq!(line["status"], 200);
    assert!(line["duration_ms"].is_number());
    assert_eq!(line["request_id"], first.header("x-request-id"));
    let timestamp = line["timestamp"].as_str().unwrap();
    assert!(chrono::DateTime::parse_from_rfc3339(timestamp).is_ok());
    assert!(line.as_object().unwrap().values().all(|v| !v.is_object()));
    assert!(line.get("trace_id").is_none());

    assert_eq!(requests[1]["status"], 404);
    assert_eq!(requests[1]["level"], "INFO");
    assert_ne!(requests[1]["request_id"], line["request_id"]);
    assert!(!logs.text().contains("hunter2") && !logs.text().contains("sekrit"));
}

#[tokio::test]
async fn failures_are_errors_with_their_cause() {
    let app = TestApp::start().await;
    let token = app.new_token().await;
    let (logs, _guard) = Logs::collect(LogFormat::Json, Level::INFO);
    sqlx::query("ALTER TABLE deployment RENAME TO gone")
        .execute(&app.db)
        .await
        .unwrap();
    let reply = app.get("/api/deployments", &token).await;

    assert_eq!(reply.status, 500);
    assert_eq!(reply.body, json!({"error": "Internal server error"}));
    let requests = logs.requests();
    assert_eq!(requests.len(), 1);
    assert_eq!(requests[0]["level"], "ERROR");
    assert_eq!(requests[0]["status"], 500);
    let error = requests[0]["error"].as_str().unwrap();
    assert!(error.contains("deployment"), "{error}");
}

#[tokio::test]
async fn only_failed_health_checks_are_logged() {
    let mut app = TestApp::start().await;
    let (logs, _guard) = Logs::collect(LogFormat::Json, Level::INFO);
    app.get("/health", ANONYMOUS).await;
    assert_eq!(logs.requests().len(), 0);

    app.reconfigure(|settings| settings.s3_endpoint = unreachable())
        .await;
    app.get("/health", ANONYMOUS).await;
    let requests = logs.requests();
    assert_eq!(requests[0]["level"], "ERROR");
    assert_eq!(requests[0]["status"], 503);
    assert!(requests[0]["error"].is_string());
}

#[tokio::test]
async fn traced_requests_carry_their_trace_id() {
    let app = TestApp::start().await;
    let exporter = InMemorySpanExporter::default();
    let provider = SdkTracerProvider::builder()
        .with_simple_exporter(exporter.clone())
        .build();
    let (logs, _guard) = Logs::collect_traced(LogFormat::Json, Level::INFO, Some(&provider));
    app.get("/api/version", ANONYMOUS).await;

    let spans = exporter.get_finished_spans().unwrap();
    let trace_id = spans[0].span_context.trace_id().to_string();
    assert_eq!(logs.requests()[0]["trace_id"], trace_id);
    assert_eq!(logs.lines().len(), 1);
}

#[tokio::test]
async fn sign_in_links_are_not_logged() {
    let app = TestApp::start().await;
    let (logs, _guard) = Logs::collect(LogFormat::Json, Level::INFO);
    let login = app
        .request(Method::POST, "/api/auth/cli", ANONYMOUS, Value::Null)
        .await;
    let id = login.body["id"].as_str().unwrap();
    app.request(
        Method::POST,
        &format!("/api/auth/cli/{id}"),
        ANONYMOUS,
        Value::Null,
    )
    .await;

    assert_eq!(logs.requests()[1]["path"], "/api/auth/cli/{login_id}");
    assert!(!logs.text().contains(id));
}

#[tokio::test]
async fn the_most_detailed_logs_hold_no_credentials() {
    let app = TestApp::start().await;
    let token = app.new_token().await;
    let (logs, _guard) = Logs::collect(LogFormat::Json, Level::TRACE);
    app.get("/health", ANONYMOUS).await;
    app.get("/api/auth/me", &token).await;

    let text = logs.text();
    assert_eq!(logs.requests().len(), 1);
    assert!(!text.contains(&token));
    assert!(!text.contains("AWS4-HMAC-SHA256"));
}

#[tokio::test]
async fn text_is_for_people() {
    let app = TestApp::start().await;
    let (logs, _guard) = Logs::collect(LogFormat::Text, Level::INFO);
    app.get("/api/version", ANONYMOUS).await;

    let text = logs.text();
    assert!(text.contains("Handled request"), "{text}");
    assert!(serde_json::from_str::<Value>(&text).is_err());
}
