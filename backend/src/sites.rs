use axum::Router;
use axum::extract::{Form, Path, State};
use axum::http::header::{LOCATION, SET_COOKIE};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{Html, IntoResponse, Response};
use axum::routing::get;
use chrono::Utc;
use serde::Deserialize;

use crate::AppState;
use crate::config::Settings;
use crate::deployments::find_deployment;
use crate::error::{ApiError, ApiResult};
use crate::models::{Deployment, DeploymentState};
use crate::passwords;

// Only called by Nginx; not exposed publicly
pub fn router() -> Router<AppState> {
    Router::new()
        .route("/internal/sites/{slug}", get(resolve_site))
        .route(
            "/internal/sites/{slug}/password",
            get(ask_password).post(enter_password),
        )
}

/// The site, if visitors can reach it.
async fn online_site(state: &AppState, slug: &str) -> ApiResult<Deployment> {
    find_deployment(&mut *state.db.acquire().await?, slug)
        .await?
        .filter(|deployment| {
            deployment.state == DeploymentState::Ready
                && deployment.enabled
                && !deployment.suspended
                && deployment
                    .expires_at
                    .is_none_or(|expires_at| expires_at > Utc::now())
        })
        // Nginx's auth_request only understands 2xx, 401 and 403
        .ok_or_else(|| ApiError::new(StatusCode::FORBIDDEN, "Site not available"))
}

/// Whether a visitor has a pass or sent the password, or None after too many wrong ones.
async fn may_enter(
    state: &AppState,
    slug: &str,
    password_hash: &str,
    headers: &HeaderMap,
) -> ApiResult<Option<bool>> {
    let pass = header(headers, "x-site-pass");
    if passwords::is_valid_pass(&state.settings, pass, slug, password_hash) {
        return Ok(Some(true));
    }
    match passwords::basic_password(header(headers, "authorization")) {
        Some(password) => Ok(passwords::try_password(password, password_hash).await?),
        None => Ok(Some(false)),
    }
}

async fn resolve_site(
    State(state): State<AppState>,
    Path(slug): Path<String>,
    headers: HeaderMap,
) -> ApiResult<Response> {
    let deployment = online_site(&state, &slug).await?;
    // The version folder being served, which changes when an update completes
    let Some(folder) = deployment.folder else {
        return Err(ApiError::new(StatusCode::FORBIDDEN, "Site not available"));
    };
    if let Some(password_hash) = &deployment.password_hash {
        match may_enter(&state, &slug, password_hash, &headers).await? {
            Some(true) => {}
            Some(false) => {
                return Err(ApiError::new(StatusCode::UNAUTHORIZED, "Password required"));
            }
            // Nginx's auth_request can't pass a 429 on, so it reads the header
            None => {
                return Ok((StatusCode::UNAUTHORIZED, [("X-Site-Slow", "1")]).into_response());
            }
        }
    }
    let spa = if deployment.spa { "1" } else { "0" };
    let private = if deployment.password_hash.is_some() {
        "1"
    } else {
        ""
    };
    let root = format!("/{}", folder.strip_suffix('/').unwrap_or(&folder));
    Ok((
        StatusCode::NO_CONTENT,
        [
            ("X-Site-Spa", spa.to_owned()),
            ("X-Site-Private", private.to_owned()),
            ("X-Site-Root", root),
        ],
    )
        .into_response())
}

fn header<'a>(headers: &'a HeaderMap, name: &str) -> &'a str {
    headers
        .get(name)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("")
}

/// Where to go on the site once the password is right. Browsers read `//host` and
/// `/\host` as other sites, so those lead to the home page instead.
fn local_path(to: &str) -> &str {
    let local = to.starts_with('/')
        && !to.starts_with("//")
        && to
            .bytes()
            .all(|byte| byte.is_ascii_graphic() && byte != b'\\');
    if local { to } else { "/" }
}

fn password_page(settings: &Settings, slug: &str, to: &str, wrong: bool) -> Response {
    let to = local_path(to)
        .replace('&', "&amp;")
        .replace('"', "&quot;")
        .replace('<', "&lt;");
    let (invalid, error) = if wrong {
        (
            r#" aria-invalid="true" aria-describedby="error""#,
            r#"<p id="error" role="alert">Sorry, try again.</p>"#,
        )
    } else {
        ("", "")
    };
    // Without the path, as whoever sent the link could hide a command in it
    let link = match &settings.sites_origin {
        Some(origin) => {
            origin
                .as_str()
                .trim_end_matches('/')
                .replacen("://", &format!("://{slug}."), 1)
        }
        None => "&lt;this link&gt;".into(),
    };
    // The path goes last, so nothing in it is filled in
    let page = include_str!("password.html")
        .replace("{slug}", slug)
        .replace("{link}", &link)
        .replace("{invalid}", invalid)
        .replace("{error}", error)
        .replace("{to}", &to);
    (StatusCode::UNAUTHORIZED, Html(page)).into_response()
}

fn see_other(to: &str) -> Response {
    (
        StatusCode::SEE_OTHER,
        [(LOCATION, local_path(to).to_owned())],
    )
        .into_response()
}

async fn ask_password(
    State(state): State<AppState>,
    Path(slug): Path<String>,
    headers: HeaderMap,
) -> ApiResult<Response> {
    let to = header(&headers, "x-original-uri");
    Ok(match online_site(&state, &slug).await?.password_hash {
        Some(_) => password_page(&state.settings, &slug, to, false),
        None => see_other(to),
    })
}

#[derive(Deserialize)]
struct EnteredPassword {
    password: String,
    #[serde(default)]
    to: String,
}

async fn enter_password(
    State(state): State<AppState>,
    Path(slug): Path<String>,
    Form(form): Form<EnteredPassword>,
) -> ApiResult<Response> {
    let Some(hash) = online_site(&state, &slug).await?.password_hash else {
        return Ok(see_other(&form.to));
    };
    if !passwords::is_correct(form.password, hash.clone()).await? {
        return Ok(password_page(&state.settings, &slug, &form.to, true));
    }
    // Nginx adds Secure where sites are served over HTTPS
    let cookie = format!(
        "redoost_site={}; Path=/; Max-Age={}; HttpOnly; SameSite=Lax",
        passwords::new_pass(&state.settings, &slug, &hash),
        passwords::PASS_LIFETIME.num_seconds()
    );
    Ok(([(SET_COOKIE, cookie)], see_other(&form.to)).into_response())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_leads_back_to_the_site() {
        for path in ["/", "/docs?page=2&x=%22", "/a//b"] {
            assert_eq!(local_path(path), path);
        }
        for path in [
            "",
            "https://evil.example",
            "//evil.example",
            "/\\evil.example",
            "/\t/evil.example",
            "/\r\nSet-Cookie: a=b",
        ] {
            assert_eq!(local_path(path), "/", "{path:?}");
        }
    }
}
