mod common;

use common::{ANONYMOUS, TestApp, digest};
use serde_json::{Value, json};

const CONTENT: &[u8] = b"x";

async fn dev_token(app: &TestApp) -> String {
    let body = app.post("/api/auth/dev", ANONYMOUS, Value::Null).await.body;
    assert_eq!(body["user"]["admin"], json!(true));
    body["token"].as_str().unwrap().to_string()
}

#[tokio::test]
async fn admins_see_every_user_and_their_sites() {
    let app = TestApp::start_with(|settings| {
        settings.admin_emails = vec!["dev@localhost".into()];
    })
    .await;
    let admin = dev_token(&app).await;
    let other = app.new_token().await;
    let manifest = json!({"files": [{"path": "index.html", "size": 1, "sha256": digest(CONTENT)}]});
    let created = app.post("/api/deployments", &other, manifest.clone()).await;
    assert_eq!(app.upload(&created.body, "index.html", CONTENT).await, 204);
    let slug = created.body["slug"].as_str().unwrap();
    let url = format!("/api/deployments/{slug}/complete");
    assert_eq!(app.post(&url, &other, manifest).await.status, 200);

    let response = app.get("/api/admin/users", &admin).await;

    assert_eq!(response.status, 200);
    assert_eq!(
        response.body["limit"],
        json!(app.settings().max_account_size)
    );
    let users = response.body["users"].as_array().unwrap();
    assert_eq!(users.len(), 2);
    let owner = users
        .iter()
        .find(|user| user["sites"] != json!([]))
        .unwrap();
    assert_eq!(owner["sites"][0]["slug"], json!(slug));
    assert_eq!(owner["used"], json!(1));
    assert!(owner["created_at"].is_string());
    // Both have made requests: the admin signed in, the other published
    assert!(users.iter().all(|user| user["last_seen_at"].is_string()));
    assert_eq!(
        app.get("/api/auth/me", &admin).await.body["admin"],
        json!(true)
    );
}

#[tokio::test]
async fn only_admin_sessions_see_users() {
    let app = TestApp::start().await;
    let token = app.new_token().await;

    assert_eq!(app.get("/api/admin/users", ANONYMOUS).await.status, 401);
    assert_eq!(app.get("/api/admin/users", &token).await.status, 403);
    assert_eq!(
        app.get("/api/auth/me", &token).await.body["admin"],
        json!(false)
    );
}
