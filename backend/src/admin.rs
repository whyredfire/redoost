use std::collections::HashMap;

use axum::body::Bytes;
use axum::extract::{Path, RawQuery, State};
use axum::http::StatusCode;
use axum::routing::{delete, get};
use axum::{Json, Router};
use chrono::{DateTime, TimeDelta, Utc};
use serde::Serialize;
use serde_json::{Value, json};
use uuid::Uuid;

use crate::AppState;
use crate::auth::{Principal, delete_account, is_admin};
use crate::deployments::{find_deployment, remove_sites};
use crate::error::{ApiError, ApiResult, parse_body};
use crate::models::{Deployment, SitesChange, User, UserChange, now};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/admin/users", get(list_users))
        .route("/api/admin/stats", get(read_stats))
        .route(
            "/api/admin/users/{user_id}",
            delete(delete_user).patch(change_user),
        )
        .route(
            "/api/admin/sites/{slug}",
            delete(delete_site).patch(change_site),
        )
}

// The same sum as used_storage in deployments.rs, for every user at once, so
// pages can be sorted by it; a macro, as sqlx only takes SQL built at compile time
macro_rules! used_by_owner {
    () => {
        "SELECT owner_id, sum(size)::bigint AS used FROM (
             SELECT owner_id, storage_size + pending_size AS size FROM deployment
             WHERE state = 'ready' OR locked_until > $1
             UNION ALL
             SELECT owner_id, size FROM discarded_folder WHERE delete_after > $1
         ) AS counted GROUP BY owner_id"
    };
}

const PAGE_SIZE: i64 = 50;

#[derive(Serialize)]
struct Overview {
    /// Bytes users' sites may use when an admin hasn't set their own limit
    limit: u64,
    /// Users matching the search, on every page
    total: i64,
    page_size: i64,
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

#[derive(sqlx::FromRow)]
struct UserRow {
    #[sqlx(flatten)]
    user: User,
    used: i64,
    total: i64,
}

/// ?q= matches emails, names and site addresses; ?page= counts from 1.
fn read_search(query: Option<&str>) -> ApiResult<(String, i64)> {
    let mut search = String::new();
    let mut page = 1;
    for (name, value) in form_urlencoded::parse(query.unwrap_or_default().as_bytes()) {
        match &*name {
            "q" => search = value.trim().to_owned(),
            "page" => {
                page = value
                    .parse()
                    .ok()
                    .filter(|page| *page >= 1)
                    .ok_or_else(|| ApiError::invalid("page", "must be a whole number from 1"))?;
            }
            _ => {}
        }
    }
    Ok((search, page))
}

/// A LIKE pattern finding the text anywhere, with its wildcards taken literally.
fn containing(text: &str) -> String {
    let escaped = text
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_");
    format!("%{escaped}%")
}

/// A page of users, most storage first.
async fn list_users(
    State(state): State<AppState>,
    principal: Principal,
    RawQuery(query): RawQuery,
) -> ApiResult<Json<Overview>> {
    principal.admin(&state.settings)?;
    let (search, page) = read_search(query.as_deref())?;
    let mut db = state.db.acquire().await?;
    let rows: Vec<UserRow> = sqlx::query_as(concat!(
        "WITH used AS (",
        used_by_owner!(),
        ")
         SELECT users.*, coalesce(used.used, 0)::bigint AS used, count(*) OVER () AS total
         FROM users LEFT JOIN used ON used.owner_id = users.id
         WHERE $2 = '' OR users.email ILIKE $3 OR users.name ILIKE $3 OR EXISTS (
             SELECT FROM deployment WHERE owner_id = users.id AND slug ILIKE $3
         )
         ORDER BY used DESC, users.created_at DESC, users.id
         LIMIT $4 OFFSET $5"
    ))
    .bind(now())
    .bind(&search)
    .bind(containing(&search))
    .bind(PAGE_SIZE)
    .bind((page - 1) * PAGE_SIZE)
    .fetch_all(&mut *db)
    .await?;
    let ids: Vec<Uuid> = rows.iter().map(|row| row.user.id).collect();
    let sites: Vec<Deployment> = sqlx::query_as(
        "SELECT * FROM deployment WHERE state = 'ready' AND owner_id = ANY($1)
         ORDER BY created_at DESC",
    )
    .bind(&ids)
    .fetch_all(&mut *db)
    .await?;
    let mut by_owner: HashMap<Uuid, Vec<Deployment>> = HashMap::new();
    for site in sites {
        by_owner.entry(site.owner_id).or_default().push(site);
    }
    let overview = Overview {
        limit: state.settings.max_account_size,
        // Past the last page there are no rows to count with
        total: rows.first().map_or(0, |row| row.total),
        page_size: PAGE_SIZE,
        users: rows
            .into_iter()
            .map(|UserRow { user, used, .. }| UserOverview {
                created_at: user.created_at,
                limit: user.account_limit(&state.settings),
                storage_limit: user.storage_limit,
                admin: is_admin(&state.settings, &user),
                last_seen_at: user.last_seen_at,
                used,
                sites: by_owner.remove(&user.id).unwrap_or_default(),
                user,
            })
            .collect(),
    };
    Ok(Json(overview))
}

/// Totals for the whole server.
async fn read_stats(State(state): State<AppState>, principal: Principal) -> ApiResult<Json<Value>> {
    principal.admin(&state.settings)?;
    let now = now();
    let (users, active_users, sites, sites_online, storage_used): (i64, i64, i64, i64, i64) =
        sqlx::query_as(concat!(
            "SELECT
                 (SELECT count(*) FROM users),
                 (SELECT count(*) FROM users WHERE last_seen_at > $2),
                 (SELECT count(*) FROM deployment WHERE state = 'ready'),
                 (SELECT count(*) FROM deployment WHERE state = 'ready' AND enabled AND NOT suspended
                     AND (expires_at IS NULL OR expires_at > $1)),
                 (SELECT coalesce(sum(used), 0)::bigint FROM (",
            used_by_owner!(),
            ") AS used)"
        ))
        .bind(now)
        .bind(now - TimeDelta::days(30))
        .fetch_one(&state.db)
        .await?;
    Ok(Json(json!({
        "users": users,
        "active_users": active_users,
        "sites": sites,
        "sites_online": sites_online,
        "storage_used": storage_used,
    })))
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
        sqlx::query_as("UPDATE deployment SET suspended = NOT $2 WHERE slug = $1 RETURNING *")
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
    let deployment = find_deployment(&mut *state.db.acquire().await?, &slug)
        .await?
        .ok_or_else(site_not_found)?;
    remove_sites(&state, &[deployment]).await?;
    Ok(StatusCode::NO_CONTENT)
}

fn user_not_found() -> ApiError {
    ApiError::new(StatusCode::NOT_FOUND, "User not found")
}

/// A user ID from the path; one that isn't a UUID names no user.
fn parse_user_id(id: &str) -> ApiResult<Uuid> {
    id.parse().map_err(|_| user_not_found())
}

async fn delete_user(
    State(state): State<AppState>,
    principal: Principal,
    Path(user_id): Path<String>,
) -> ApiResult<StatusCode> {
    principal.admin(&state.settings)?;
    let user: User = sqlx::query_as("SELECT * FROM users WHERE id = $1")
        .bind(parse_user_id(&user_id)?)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(user_not_found)?;
    // Admins, the one asking included, are removed from REDOOST_ADMIN_EMAILS first
    if is_admin(&state.settings, &user) {
        return Err(ApiError::new(
            StatusCode::FORBIDDEN,
            "Admins can't be deleted here",
        ));
    }
    delete_account(&state, user.id).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Sets how much storage the user's sites may use.
async fn change_user(
    State(state): State<AppState>,
    principal: Principal,
    Path(user_id): Path<String>,
    body: Bytes,
) -> ApiResult<Json<Value>> {
    principal.admin(&state.settings)?;
    let user_id = parse_user_id(&user_id)?;
    let storage_limit = parse_body::<UserChange>(&body)?.validate()?;
    let changed = sqlx::query("UPDATE users SET storage_limit = $2 WHERE id = $1")
        .bind(user_id)
        .bind(storage_limit)
        .execute(&state.db)
        .await?;
    if changed.rows_affected() == 0 {
        return Err(user_not_found());
    }
    // As the user list names them, like the other changes answering with what changed
    let limit = storage_limit.unwrap_or(state.settings.max_account_size as i64);
    Ok(Json(json!({
        "id": user_id,
        "storage_limit": storage_limit,
        "limit": limit,
    })))
}
