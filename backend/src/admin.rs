use std::collections::HashMap;

use axum::body::Bytes;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::routing::{delete, get};
use axum::{Json, Router};
use chrono::{DateTime, Utc};
use serde::Serialize;

use crate::AppState;
use crate::auth::{Principal, delete_account, is_admin};
use crate::deployments::{find_deployment, remove_sites};
use crate::error::{ApiError, ApiResult, parse_body};
use crate::models::{Deployment, SitesChange, User, UserChange, now};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/admin/users", get(list_users))
        .route(
            "/api/admin/users/{user_id}",
            delete(delete_user).patch(change_user),
        )
        .route(
            "/api/admin/sites/{slug}",
            delete(delete_site).patch(change_site),
        )
}

#[derive(Serialize)]
struct Overview {
    /// Bytes users' sites may use when an admin hasn't set their own limit
    limit: u64,
    users: Vec<UserOverview>,
}

#[derive(Serialize)]
struct UserOverview {
    #[serde(flatten)]
    user: User,
    created_at: DateTime<Utc>,
    /// Listed in REDOOST_ADMIN_EMAILS, so they can't be deleted here
    admin: bool,
    /// When they last signed in or made a request, or null if never since this was recorded
    last_seen_at: Option<DateTime<Utc>>,
    /// Bytes the user's sites may use
    limit: i64,
    /// The limit an admin set, or null for the server's
    storage_limit: Option<i64>,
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
                limit: user.account_limit(&state.settings),
                storage_limit: user.storage_limit,
                admin: is_admin(&state.settings, &user),
                last_seen_at: user.last_seen_at,
                used: used.get(&user.id).copied().unwrap_or(0),
                sites: by_owner.remove(&user.id).unwrap_or_default(),
                user,
            })
            .collect(),
    };
    Ok(Json(overview))
}

fn site_not_found() -> ApiError {
    ApiError::new(StatusCode::NOT_FOUND, "Deployment not found")
}

/// Takes any site offline or back online, as with abuse reports.
async fn change_site(
    State(state): State<AppState>,
    principal: Principal,
    Path(slug): Path<String>,
    body: Bytes,
) -> ApiResult<Json<Deployment>> {
    principal.admin(&state.settings)?;
    let change: SitesChange = parse_body(&body)?;
    let deployment: Deployment =
        sqlx::query_as("UPDATE deployment SET enabled = $2 WHERE slug = $1 RETURNING *")
            .bind(&slug)
            .bind(change.enabled)
            .fetch_optional(&state.db)
            .await?
            .ok_or_else(site_not_found)?;
    Ok(Json(deployment))
}

async fn delete_site(
    State(state): State<AppState>,
    principal: Principal,
    Path(slug): Path<String>,
) -> ApiResult<StatusCode> {
    principal.admin(&state.settings)?;
    let mut tx = state.db.begin().await?;
    let deployment = find_deployment(&mut tx, &slug)
        .await?
        .ok_or_else(site_not_found)?;
    remove_sites(&mut tx, &state.storage, &[deployment]).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn delete_user(
    State(state): State<AppState>,
    principal: Principal,
    Path(user_id): Path<String>,
) -> ApiResult<StatusCode> {
    principal.admin(&state.settings)?;
    let user: User = sqlx::query_as("SELECT * FROM users WHERE id = $1")
        .bind(&user_id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| ApiError::new(StatusCode::NOT_FOUND, "User not found"))?;
    // Admins, the one asking included, are removed from REDOOST_ADMIN_EMAILS first
    if is_admin(&state.settings, &user) {
        return Err(ApiError::new(
            StatusCode::FORBIDDEN,
            "Admins can't be deleted here",
        ));
    }
    delete_account(&state, &user.id).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Sets how much storage the user's sites may use.
async fn change_user(
    State(state): State<AppState>,
    principal: Principal,
    Path(user_id): Path<String>,
    body: Bytes,
) -> ApiResult<StatusCode> {
    principal.admin(&state.settings)?;
    let storage_limit = parse_body::<UserChange>(&body)?.validate()?;
    let changed = sqlx::query("UPDATE users SET storage_limit = $2 WHERE id = $1")
        .bind(&user_id)
        .bind(storage_limit)
        .execute(&state.db)
        .await?;
    if changed.rows_affected() == 0 {
        return Err(ApiError::new(StatusCode::NOT_FOUND, "User not found"));
    }
    Ok(StatusCode::NO_CONTENT)
}
