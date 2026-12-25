mod common;

use chrono::TimeDelta;
use common::{remove_env, serial, set_env};
use redoost_api::config::Settings;
use redoost_api::logs::LogFormat;

fn settings_with(vars: &[(&str, Option<&str>)]) -> anyhow::Result<Settings> {
    let before: Vec<_> = vars
        .iter()
        .map(|(name, _)| (*name, std::env::var(name).ok()))
        .collect();
    for (name, value) in vars {
        match value {
            Some(value) => set_env(name, value),
            None => remove_env(name),
        }
    }
    let settings = Settings::from_env();
    for (name, value) in before {
        match value {
            Some(value) => set_env(name, &value),
            None => remove_env(name),
        }
    }
    settings
}

#[tokio::test]
async fn database_must_be_postgres() {
    let _serial = serial().await;
    for url in [
        None,
        Some("sqlite+aiosqlite:///./redoost.db"),
        Some("mysql://host/redoost"),
    ] {
        assert!(
            settings_with(&[("REDOOST_DATABASE_URL", url)]).is_err(),
            "{url:?}"
        );
    }
}

#[tokio::test]
async fn database_urls_are_postgres_urls() {
    let _serial = serial().await;
    for url in [
        "postgresql://user:password@host/redoost",
        "postgres://user:password@host/redoost",
    ] {
        let settings = settings_with(&[("REDOOST_DATABASE_URL", Some(url))]).unwrap();
        assert_eq!(settings.database_url, url);
    }
    for url in [
        "postgresql+asyncpg://user:password@host/redoost",
        "mysql://user:password@host/redoost",
    ] {
        assert!(
            settings_with(&[("REDOOST_DATABASE_URL", Some(url))]).is_err(),
            "{url}"
        );
    }
}

#[tokio::test]
async fn settings_load_prefixed_environment() {
    let _serial = serial().await;
    let settings = settings_with(&[
        ("REDOOST_S3_BUCKET", Some("test-sites")),
        ("REDOOST_LOG_LEVEL", Some("debug")),
    ])
    .unwrap();

    assert_eq!(settings.s3_bucket, "test-sites");
    assert_eq!(settings.log_level, tracing::Level::DEBUG);
}

#[tokio::test]
async fn logs_are_json_unless_text_is_asked_for() {
    let _serial = serial().await;
    for (value, expected) in [
        (None, Some(LogFormat::Json)),
        (Some("json"), Some(LogFormat::Json)),
        (Some("text"), Some(LogFormat::Text)),
        (Some("xml"), None),
    ] {
        let settings = settings_with(&[("REDOOST_LOG_FORMAT", value)]);
        assert_eq!(settings.ok().map(|settings| settings.log_format), expected);
    }
}

#[tokio::test]
async fn internal_and_public_storage_endpoints_are_distinct_settings() {
    let _serial = serial().await;
    let settings = settings_with(&[
        ("REDOOST_S3_ENDPOINT", Some("http://garage:3900")),
        (
            "REDOOST_S3_PUBLIC_ENDPOINT",
            Some("https://uploads.example.com"),
        ),
    ])
    .unwrap();

    assert_eq!(
        settings.s3_endpoint.as_str().trim_end_matches('/'),
        "http://garage:3900"
    );
    assert_eq!(
        settings.s3_public_endpoint.as_str().trim_end_matches('/'),
        "https://uploads.example.com"
    );
}

#[tokio::test]
async fn sizes_take_bytes_or_units() {
    let _serial = serial().await;
    for size in ["20MiB", "20971520"] {
        let settings = settings_with(&[("REDOOST_MAX_FILE_SIZE", Some(size))]).unwrap();
        assert_eq!(settings.max_file_size, 20 * 1024 * 1024, "{size}");
    }
}

#[tokio::test]
async fn upload_window_takes_durations() {
    let _serial = serial().await;
    for (window, seconds) in [("1h", 3600), ("30m", 1800), ("90s", 90)] {
        let settings = settings_with(&[("REDOOST_UPLOAD_WINDOW", Some(window))]).unwrap();
        assert_eq!(
            settings.upload_window,
            TimeDelta::seconds(seconds),
            "{window}"
        );
    }
}

#[tokio::test]
async fn upload_window_is_capped_at_24_hours() {
    let _serial = serial().await;
    assert!(settings_with(&[("REDOOST_UPLOAD_WINDOW", Some("25h"))]).is_err());
}

#[tokio::test]
async fn sign_in_needs_exactly_one_method() {
    let _serial = serial().await;
    let neither = settings_with(&[("REDOOST_DEV_SIGN_IN", Some("false"))]);
    let both = settings_with(&[
        ("REDOOST_DEV_SIGN_IN", Some("true")),
        ("REDOOST_OIDC_ISSUER", Some("https://accounts.google.com")),
        ("REDOOST_OIDC_CLIENT_ID", Some("redoost")),
        ("REDOOST_OIDC_CLIENT_SECRET", Some("secret")),
    ]);

    for settings in [neither, both] {
        let error = settings.unwrap_err().to_string();
        assert!(
            error.contains("either a sign-in provider or dev sign-in"),
            "{error}"
        );
    }
}

#[tokio::test]
async fn github_can_be_the_only_provider() {
    let _serial = serial().await;
    let github = |secret| {
        settings_with(&[
            ("REDOOST_DEV_SIGN_IN", Some("false")),
            ("REDOOST_GITHUB_CLIENT_ID", Some("redoost")),
            ("REDOOST_GITHUB_CLIENT_SECRET", secret),
        ])
    };

    assert!(github(Some("secret")).is_ok());
    let error = github(None).unwrap_err().to_string();
    assert!(error.contains("needs a client secret"), "{error}");
}
