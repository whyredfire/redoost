use std::collections::HashMap;

use axum::extract::State;
use axum::routing::get;
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use serde::Serialize;

use crate::AppState;
use crate::auth::Principal;
use crate::error::ApiResult;
use crate::models::{Deployment, User, now};

pub fn router() -> Router<AppState> {
    Router::new().route("/api/admin/users", get(list_users))
}

#[derive(Serialize)]
struct Overview {
    /// Storage each user may use, in bytes
    limit: u64,
    users: Vec<UserOverview>,
}

#[derive(Serialize)]
struct UserOverview {
    #[serde(flatten)]
    user: User,
    created_at: DateTime<Utc>,
    /// When they last signed in or made a request, or null if never since this was recorded
    last_seen_at: Option<DateTime<Utc>>,
    /// Bytes counted against the user's limit, as GET /api/deployments/usage counts them
    used: i64,
    /// Ready sites, newest first
    sites: Vec<Deployment>,
}

// shortcut: loads every user and site in one response; paginate once there are thousands
async fn list_users(
    State(state): State<AppState>,
    principal: Principal,
) -> ApiResult<Json<Overview>> {
    principal.admin(&state.settings)?;
    let mut db = state.db.acquire().await?;
    let users: Vec<User> = sqlx::query_as("SELECT * FROM users ORDER BY created_at DESC")
        .fetch_all(&mut *db)
        .await?;
    let sites: Vec<Deployment> =
        sqlx::query_as("SELECT * FROM deployment WHERE state = 'ready' ORDER BY created_at DESC")
            .fetch_all(&mut *db)
            .await?;
    // The same sum as used_storage in deployments.rs, for every user at once
    let used: HashMap<String, i64> = sqlx::query_as::<_, (String, i64)>(
        "SELECT owner_id, sum(size)::bigint FROM (
             SELECT owner_id, storage_size + pending_size AS size FROM deployment
             WHERE state = 'ready' OR locked_until > $1
             UNION ALL
             SELECT owner_id, size FROM discarded_folder WHERE delete_after > $1
         ) AS counted GROUP BY owner_id",
    )
    .bind(now())
    .fetch_all(&mut *db)
    .await?
    .into_iter()
    .collect();
    let mut by_owner: HashMap<String, Vec<Deployment>> = HashMap::new();
    for site in sites {
        by_owner
            .entry(site.owner_id.clone())
            .or_default()
            .push(site);
    }
    let overview = Overview {
        limit: state.settings.max_account_size,
        users: users
            .into_iter()
            .map(|user| UserOverview {
                created_at: user.created_at,
                last_seen_at: user.last_seen_at,
                used: used.get(&user.id).copied().unwrap_or(0),
                sites: by_owner.remove(&user.id).unwrap_or_default(),
                user,
            })
            .collect(),
    };
    Ok(Json(overview))
}
