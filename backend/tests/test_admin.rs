mod common;

use common::{ANONYMOUS, TestApp, digest};
use serde_json::{Value, json};

const CONTENT: &[u8] = b"x";

async fn dev_token(app: &TestApp) -> String {
    let body = app.post("/api/auth/dev", ANONYMOUS, Value::Null).await.body;
    assert_eq!(body["user"]["admin"], json!(true));
    body["token"].as_str().unwrap().to_string()
}

/// Starts the API with the dev user as its admin, and signs them in.
async fn with_admin() -> (TestApp, String) {
    let app = TestApp::start_with(|settings| {
        settings.admin_emails = vec!["dev@localhost".into()];
    })
    .await;
    let admin = dev_token(&app).await;
    (app, admin)
}

async fn publish(app: &TestApp, token: &str) -> String {
    let manifest = json!({"files": [{"path": "index.html", "size": 1, "sha256": digest(CONTENT)}]});
    let created = app.post("/api/deployments", token, manifest.clone()).await;
    assert_eq!(app.upload(&created.body, "index.html", CONTENT).await, 204);
    let slug = created.body["slug"].as_str().unwrap().to_string();
    let url = format!("/api/deployments/{slug}/complete");
    assert_eq!(app.post(&url, token, manifest).await.status, 200);
    slug
}

#[tokio::test]
async fn admins_see_every_user_and_their_sites() {
    let (app, admin) = with_admin().await;
    let other = app.new_token().await;
    let slug = publish(&app, &other).await;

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
    assert_eq!(owner["admin"], json!(false));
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

#[tokio::test]
async fn admins_take_any_site_offline_and_delete_it() {
    let (app, admin) = with_admin().await;
    let other = app.new_token().await;
    let slug = publish(&app, &other).await;
    let site = format!("/api/admin/sites/{slug}");
    let served = format!("/internal/sites/{slug}");

    let offline = app.patch(&site, &admin, json!({"enabled": false})).await;
    assert_eq!(offline.status, 200);
    assert_eq!(offline.body["suspended"], json!(true));
    assert_eq!(app.get(&served, ANONYMOUS).await.status, 403);
    // Its owner can't put it back
    let owned = format!("/api/deployments/{slug}");
    let turned = app.patch(&owned, &other, json!({"enabled": true})).await;
    assert_eq!(turned.status, 200);
    assert_eq!(app.get(&served, ANONYMOUS).await.status, 403);
    let online = app.patch(&site, &admin, json!({"enabled": true})).await;
    assert_eq!(online.body["suspended"], json!(false));
    assert_eq!(app.get(&served, ANONYMOUS).await.status, 204);

    assert_eq!(app.delete(&site, &admin).await.status, 204);
    assert_eq!(app.get(&served, ANONYMOUS).await.status, 403);
    assert_eq!(app.delete(&site, &admin).await.status, 404);
    let missing = app.patch(&site, &admin, json!({"enabled": false})).await;
    assert_eq!(missing.status, 404);
}

#[tokio::test]
async fn admins_delete_users_but_not_admins() {
    let (app, admin) = with_admin().await;
    let other = app.new_token().await;
    let slug = publish(&app, &other).await;
    let me = app.get("/api/auth/me", &admin).await.body;
    let other_id = common::claims(&other)["sub"].as_str().unwrap().to_string();

    let own = format!("/api/admin/users/{}", me["id"].as_str().unwrap());
    assert_eq!(app.delete(&own, &admin).await.status, 403);
    let user = format!("/api/admin/users/{other_id}");
    assert_eq!(app.delete(&user, &admin).await.status, 204);

    assert_eq!(app.get("/api/auth/me", &other).await.status, 401);
    let served = format!("/internal/sites/{slug}");
    assert_eq!(app.get(&served, ANONYMOUS).await.status, 403);
    assert_eq!(app.delete(&user, &admin).await.status, 404);
}

#[tokio::test]
async fn only_admin_sessions_change_sites_and_users() {
    let app = TestApp::start().await;
    let token = app.new_token().await;
    let slug = publish(&app, &token).await;
    let site = format!("/api/admin/sites/{slug}");

    let offline = app.patch(&site, &token, json!({"enabled": false})).await;
    assert_eq!(offline.status, 403);
    assert_eq!(app.delete(&site, &token).await.status, 403);
    assert_eq!(
        app.delete("/api/admin/users/anyone", &token).await.status,
        403
    );
    assert_eq!(
        app.get(&format!("/internal/sites/{slug}"), ANONYMOUS)
            .await
            .status,
        204
    );
}

#[tokio::test]
async fn admins_change_storage_limits() {
    let (app, admin) = with_admin().await;
    let other = app.new_token().await;
    let id = common::claims(&other)["sub"].as_str().unwrap().to_string();
    let user = format!("/api/admin/users/{id}");
    let default = json!(app.settings().max_account_size);

    // One byte is less than any site, so publishing is refused
    let changed = app.patch(&user, &admin, json!({"storage_limit": 0})).await;
    assert_eq!(changed.status, 200);
    assert_eq!(
        changed.body,
        json!({"id": id, "storage_limit": 0, "limit": 0})
    );
    let usage = app.get("/api/deployments/usage", &other).await.body;
    assert_eq!(usage["limit"], json!(0));
    let manifest = json!({"files": [{"path": "index.html", "size": 1, "sha256": digest(CONTENT)}]});
    let refused = app.post("/api/deployments", &other, manifest).await;
    assert_eq!(refused.status, 403);
    let listed = app.get("/api/admin/users", &admin).await.body;
    let row = listed["users"]
        .as_array()
        .unwrap()
        .iter()
        .find(|row| row["id"] == json!(id))
        .unwrap();
    assert_eq!(
        (row["limit"].clone(), row["storage_limit"].clone()),
        (json!(0), json!(0))
    );

    // Null goes back to the server's limit
    let reset = app
        .patch(&user, &admin, json!({"storage_limit": null}))
        .await;
    assert_eq!(reset.status, 200);
    assert_eq!(reset.body["limit"], default);
    assert_eq!(
        app.get("/api/deployments/usage", &other).await.body["limit"],
        default
    );
    publish(&app, &other).await;

    for invalid in [
        json!({}),
        json!({"storage_limit": -1}),
        json!({"storage_limit": "1GiB"}),
    ] {
        assert_eq!(
            app.patch(&user, &admin, invalid.clone()).await.status,
            422,
            "{invalid}"
        );
    }
    let missing = app
        .patch(
            "/api/admin/users/missing",
            &admin,
            json!({"storage_limit": 1}),
        )
        .await;
    assert_eq!(missing.status, 404);
    let own = app
        .patch(&user, &other, json!({"storage_limit": null}))
        .await;
    assert_eq!(own.status, 403);
}

#[tokio::test]
async fn admins_search_and_page_through_users() {
    let (app, admin) = with_admin().await;
    let owner = app.new_token().await;
    let slug = publish(&app, &owner).await;
    for _ in 0..50 {
        app.new_token().await;
    }

    let first = app.get("/api/admin/users", &admin).await.body;
    assert_eq!(first["total"], json!(52));
    assert_eq!(first["page_size"], json!(50));
    assert_eq!(first["users"].as_array().unwrap().len(), 50);
    // Most storage first
    assert_eq!(first["users"][0]["sites"][0]["slug"], json!(slug));
    let second = app.get("/api/admin/users?page=2", &admin).await.body;
    assert_eq!(second["users"].as_array().unwrap().len(), 2);
    let past = app.get("/api/admin/users?page=3", &admin).await.body;
    assert_eq!(past["users"], json!([]));

    let by_slug = app
        .get(&format!("/api/admin/users?q={}", &slug[2..8]), &admin)
        .await
        .body;
    assert_eq!(by_slug["total"], json!(1));
    assert_eq!(by_slug["users"][0]["sites"][0]["slug"], json!(slug));
    let by_email = app.get("/api/admin/users?q=DEV%40local", &admin).await.body;
    assert_eq!(by_email["users"][0]["email"], json!("dev@localhost"));
    // Wildcards are matched literally
    let wildcard = app.get("/api/admin/users?q=%25", &admin).await.body;
    assert_eq!(wildcard["total"], json!(0));

    for page in ["0", "-1", "two"] {
        let response = app
            .get(&format!("/api/admin/users?page={page}"), &admin)
            .await;
        assert_eq!(response.status, 422, "{page}");
    }
}

#[tokio::test]
async fn admins_see_totals() {
    let (app, admin) = with_admin().await;
    let other = app.new_token().await;
    let slug = publish(&app, &other).await;
    publish(&app, &other).await;
    let offline = json!({"enabled": false});
    let site = format!("/api/admin/sites/{slug}");
    assert_eq!(app.patch(&site, &admin, offline).await.status, 200);

    let stats = app.get("/api/admin/stats", &admin).await;

    assert_eq!(stats.status, 200);
    assert_eq!(
        stats.body,
        json!({
            "users": 2,
            "active_users": 2,
            "sites": 2,
            "sites_online": 1,
            "storage_used": 2,
        })
    );
    assert_eq!(app.get("/api/admin/stats", &other).await.status, 403);
}
