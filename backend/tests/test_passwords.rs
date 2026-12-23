mod common;

use common::{ANONYMOUS, TestApp};
use redoost_api::auth::create_token;
use reqwest::redirect::Policy;
use serde_json::{Value, json};
use tokio::task::JoinSet;
use uuid::Uuid;

const PASSWORD: &str = "correct horse";

/// A published site of a new user's, and the user's token.
async fn site(app: &TestApp, slug: &str) -> String {
    let user = Uuid::new_v4();
    sqlx::query(
        "INSERT INTO users (id, provider, subject, created_at) VALUES ($1, 'google', $1::text, now())",
    )
    .bind(user)
    .execute(&app.db)
    .await
    .unwrap();
    sqlx::query(
        "INSERT INTO deployment (slug, state, file_count, total_size, spa, created_at, locked_until,
             owner_id, storage_size, version_count, folder)
         VALUES ($1, 'ready', 1, 1, true, now(), now(), $2, 1, 1, $1 || '/v-0123456789ab/')",
    )
    .bind(slug)
    .bind(user)
    .execute(&app.db)
    .await
    .unwrap();
    create_token(app.settings(), user)
}

async fn set_password(app: &TestApp, slug: &str, token: &str, password: Value) -> common::Reply {
    let url = format!("/api/deployments/{slug}");
    app.patch(&url, token, json!({"password": password})).await
}

/// What Nginx is told about a visitor with this pass.
async fn resolve(app: &TestApp, slug: &str, pass: &str) -> reqwest::Response {
    let url = format!("{}/internal/sites/{slug}", app.url);
    let request = app.http.get(url).header("X-Site-Pass", pass);
    request.send().await.unwrap()
}

async fn enter(app: &TestApp, slug: &str, password: &str, to: &str) -> reqwest::Response {
    let http = reqwest::Client::builder().redirect(Policy::none());
    let url = format!("{}/internal/sites/{slug}/password", app.url);
    let form = [("password", password), ("to", to)];
    let request = http.build().unwrap().post(url).form(&form);
    request.send().await.unwrap()
}

fn pass(response: &reqwest::Response) -> String {
    let cookie = response.headers()["set-cookie"].to_str().unwrap();
    assert!(cookie.contains("; HttpOnly"), "{cookie}");
    let (pair, _) = cookie.split_once(';').unwrap();
    pair.strip_prefix("redoost_site=").unwrap().to_owned()
}

#[tokio::test]
async fn visitors_need_the_password() {
    let app = TestApp::start().await;
    let slug = "brave-otter-1a2b";
    let token = site(&app, slug).await;
    let open = resolve(&app, slug, "").await;
    assert_eq!(
        (open.status().as_u16(), &open.headers()["x-site-private"]),
        (204, &"".parse().unwrap())
    );

    let changed = set_password(&app, slug, &token, json!(PASSWORD)).await;
    assert_eq!(changed.body["protected"], true);
    assert!(!changed.body.to_string().contains("argon2"));
    assert_eq!(resolve(&app, slug, "").await.status(), 401);
    assert_eq!(resolve(&app, slug, "nonsense").await.status(), 401);
    // A dashboard session isn't a pass, even the owner's
    assert_eq!(resolve(&app, slug, &token).await.status(), 401);

    let wrong = enter(&app, slug, "wrong password", "/docs?a=1&b=\"2\"").await;
    assert_eq!(wrong.status(), 401);
    assert!(!wrong.headers().contains_key("set-cookie"));
    let page = wrong.text().await.unwrap();
    assert!(page.contains("open brave-otter-1a2b"));
    assert!(page.contains("https://brave-otter-1a2b.sites.test<"));
    assert!(page.contains("Sorry, try again."));
    assert!(page.contains(r#"value="/docs?a=1&amp;b=&quot;2&quot;""#));

    let right = enter(&app, slug, PASSWORD, "/docs?a=1").await;
    assert_eq!(right.status(), 303);
    assert_eq!(right.headers()["location"], "/docs?a=1");
    let pass = pass(&right);
    let resolved = resolve(&app, slug, &pass).await;
    assert_eq!(resolved.status(), 204);
    assert_eq!(resolved.headers()["x-site-private"], "1");
    // Nor is a pass a session
    assert_eq!(app.get("/api/auth/me", &pass).await.status, 401);
}

#[tokio::test]
async fn passes_are_for_one_site_and_password() {
    let app = TestApp::start().await;
    let (slug, other) = ("brave-otter-1a2b", "quiet-heron-7f3c");
    let token = site(&app, slug).await;
    let other_token = site(&app, other).await;
    set_password(&app, slug, &token, json!(PASSWORD)).await;
    set_password(&app, other, &other_token, json!(PASSWORD)).await;
    let pass = pass(&enter(&app, slug, PASSWORD, "/").await);

    assert_eq!(resolve(&app, slug, &pass).await.status(), 204);
    assert_eq!(resolve(&app, other, &pass).await.status(), 401);

    // Setting the same password again ends earlier passes too
    set_password(&app, slug, &token, json!(PASSWORD)).await;
    assert_eq!(resolve(&app, slug, &pass).await.status(), 401);

    let cleared = set_password(&app, slug, &token, Value::Null).await;
    assert_eq!(cleared.body["protected"], false);
    assert_eq!(resolve(&app, slug, "").await.status(), 204);
    let open = enter(&app, slug, "anything", "//evil.example").await;
    assert_eq!(
        (open.status().as_u16(), &open.headers()["location"]),
        (303, &"/".parse().unwrap())
    );
}

#[tokio::test]
async fn basic_auth_opens_a_site_without_a_pass() {
    let app = TestApp::start().await;
    let slug = "brave-otter-1a2b";
    let token = site(&app, slug).await;
    set_password(&app, slug, &token, json!(PASSWORD)).await;
    let open = async |password: &str| {
        let url = format!("{}/internal/sites/{slug}", app.url);
        let request = app.http.get(url).basic_auth("", Some(password));
        request.send().await.unwrap()
    };

    // Right ones don't count as tries, even all at once
    let mut right = JoinSet::new();
    for _ in 0..30 {
        let url = format!("{}/internal/sites/{slug}", app.url);
        right.spawn(app.http.get(url).basic_auth("", Some(PASSWORD)).send());
    }
    for reply in right.join_all().await {
        let reply = reply.unwrap();
        assert_eq!(reply.status(), 204);
        assert_eq!(reply.headers()["x-site-private"], "1");
    }
    for _ in 0..20 {
        let wrong = open("wrong password").await;
        assert_eq!(wrong.status(), 401);
        assert!(!wrong.headers().contains_key("www-authenticate"));
        assert!(!wrong.headers().contains_key("x-site-slow"));
    }
    // Then not even the right one is checked, until the minute is over
    let slow = open(PASSWORD).await;
    assert_eq!(slow.status(), 401);
    assert_eq!(slow.headers()["x-site-slow"], "1");
}

#[tokio::test]
async fn other_changes_keep_the_password() {
    let app = TestApp::start().await;
    let slug = "brave-otter-1a2b";
    let token = site(&app, slug).await;
    set_password(&app, slug, &token, json!(PASSWORD)).await;

    let url = format!("/api/deployments/{slug}");
    let changed = app
        .patch(&url, &token, json!({"description": "Draft"}))
        .await;
    assert_eq!(changed.body["protected"], true);

    for password in ["short", &"a".repeat(129)] {
        let refused = set_password(&app, slug, &token, json!(password)).await;
        assert_eq!(refused.status, 422);
    }
    let stranger = app.new_token().await;
    let refused = set_password(&app, slug, &stranger, Value::Null).await;
    assert_eq!(refused.status, 403);
    assert_eq!(resolve(&app, slug, "").await.status(), 401);

    app.patch(&url, &token, json!({"enabled": false})).await;
    // Offline sites don't ask
    let page = format!("/internal/sites/{slug}/password");
    assert_eq!(app.get(&page, ANONYMOUS).await.status, 403);
}
