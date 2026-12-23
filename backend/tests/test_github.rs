mod common;

use axum::http::StatusCode;
use common::{ANONYMOUS, FakeProvider, TestApp, sign_in, sign_in_with_github};
use serde_json::{Value, json};

/// The API, with Google and GitHub sign-in served by a fake.
async fn accounts() -> (TestApp, FakeProvider) {
    let provider = FakeProvider::start().await;
    let app = TestApp::start_with(|settings| {
        provider.configure(settings);
        provider.configure_github(settings);
    })
    .await;
    (app, provider)
}

fn set_ada(provider: &FakeProvider, email: &str, verified: bool) {
    provider.set_github_user(
        json!({
            "id": 1815,
            "login": "ada",
            "name": null,
            "email": "public@example.com",
            "avatar_url": "https://avatars.githubusercontent.com/u/1815",
        }),
        json!([
            {"email": "other@example.com", "primary": false, "verified": true},
            {"email": email, "primary": true, "verified": verified},
        ]),
    );
}

async fn user_count(app: &TestApp) -> i64 {
    sqlx::query_scalar("SELECT count(*) FROM users")
        .fetch_one(&app.db)
        .await
        .unwrap()
}

#[tokio::test]
async fn github_works_on_its_own() {
    let provider = FakeProvider::start().await;
    let app = TestApp::start_with(|settings| provider.configure_github(settings)).await;
    set_ada(&provider, "ada@example.com", true);

    let config = app.get("/api/auth/config", ANONYMOUS).await.body;
    assert_eq!(
        config,
        json!({
            "oidc": null,
            "github": {
                "provider": "github",
                "authorization_endpoint": format!("{}/github/authorize", provider.base),
                "client_id": "github",
                "scope": "user:email",
            },
            "dev": false,
        })
    );
    let user = sign_in_with_github(&app).await.body["user"].clone();
    assert_eq!(
        user,
        json!({
            "id": user["id"],
            "provider": "github",
            "email": "ada@example.com",
            "name": "ada",
            "picture": "https://avatars.githubusercontent.com/u/1815",
            "admin": false,
        })
    );
}

#[tokio::test]
async fn a_verified_email_is_one_account() {
    let (app, provider) = accounts().await;
    set_ada(&provider, "Ada@Example.com", true);

    let google = sign_in(&app).await.body["user"]["id"].clone();
    let github = sign_in_with_github(&app).await.body["user"].clone();
    assert_eq!(github["id"], google);
    assert_eq!(github["provider"], "github");

    // Still the same account once the emails differ
    set_ada(&provider, "ada@example.org", true);
    assert_eq!(sign_in_with_github(&app).await.body["user"]["id"], google);
    assert_eq!(sign_in(&app).await.body["user"]["id"], google);
    assert_eq!(user_count(&app).await, 1);
}

#[tokio::test]
async fn github_first_works_too() {
    let (app, provider) = accounts().await;
    set_ada(&provider, "ada@example.com", true);

    let github = sign_in_with_github(&app).await.body["user"]["id"].clone();
    assert_eq!(sign_in(&app).await.body["user"]["id"], github);
}

#[tokio::test]
async fn unverified_emails_never_join_accounts() {
    let (app, provider) = accounts().await;
    set_ada(&provider, "ada@example.com", false);

    let google = sign_in(&app).await.body["user"]["id"].clone();
    let github = sign_in_with_github(&app).await.body["user"].clone();
    assert_ne!(github["id"], google);
    assert_eq!(github["email"], Value::Null);
}

#[tokio::test]
async fn signing_in_twice_at_once_makes_one_account() {
    let (app, provider) = accounts().await;
    set_ada(&provider, "ada@example.com", true);

    let (google, github, again) =
        tokio::join!(sign_in(&app), sign_in_with_github(&app), sign_in(&app));

    assert_eq!([google.status, github.status, again.status], [200; 3]);
    assert_eq!(user_count(&app).await, 1);
}

#[tokio::test]
async fn deleting_the_account_forgets_both_providers() {
    let (app, provider) = accounts().await;
    set_ada(&provider, "ada@example.com", true);
    sign_in(&app).await;
    let account = sign_in_with_github(&app).await.body;

    let token = account["token"].as_str().unwrap();
    assert_eq!(app.delete("/api/auth/me", token).await.status, 204);

    let again = sign_in(&app).await.body;
    assert_ne!(again["user"]["id"], account["user"]["id"]);
}

#[tokio::test]
async fn failed_github_sign_ins() {
    let provider = FakeProvider::start_with(StatusCode::BAD_REQUEST, None).await;
    let mut app = TestApp::start_with(|settings| provider.configure_github(settings)).await;
    assert_eq!(sign_in_with_github(&app).await.status, 400);

    // Nor when only the OIDC provider is set up
    app.reconfigure(|settings| {
        provider.configure(settings);
        settings.github_client_id = None;
    })
    .await;
    assert_eq!(sign_in_with_github(&app).await.status, 400);
}
