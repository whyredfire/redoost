use anyhow::{Context, Result};
use serde::Deserialize;

use crate::AppState;
use crate::oidc::{OidcError, OidcMetadata, UserInfo, access_token, client};

/// Reads the user's email addresses; their public profile needs no scope.
pub const SCOPE: &str = "user:email";

/// GitHub's endpoints, as OAuth apps have no configuration to discover.
pub fn endpoints() -> OidcMetadata {
    OidcMetadata {
        authorization_endpoint: "https://github.com/login/oauth/authorize".into(),
        token_endpoint: "https://github.com/login/oauth/access_token".into(),
        userinfo_endpoint: "https://api.github.com/user".into(),
    }
}

#[derive(Deserialize)]
struct Profile {
    /// Stable, unlike the login, which others can take once it's given up
    id: i64,
    login: String,
    name: Option<String>,
    avatar_url: Option<String>,
}

#[derive(Deserialize)]
struct Email {
    email: String,
    primary: bool,
    verified: bool,
}

pub async fn read_userinfo(
    state: &AppState,
    code: &str,
    code_verifier: &str,
    redirect_uri: &str,
) -> Result<UserInfo, OidcError> {
    let settings = &state.settings;
    let info = async {
        let client_id = settings.github_client_id.as_deref().context("No client")?;
        let client_secret = settings.github_client_secret.as_deref();
        let endpoints = &settings.github_endpoints;
        let http = client()?;
        let form = [
            ("client_id", client_id),
            ("client_secret", client_secret.unwrap_or_default()),
            ("code", code),
            ("code_verifier", code_verifier),
            ("redirect_uri", redirect_uri),
        ];
        let token = access_token(http.post(&endpoints.token_endpoint).form(&form)).await?;
        let read = async |url: &str| {
            let response = http.get(url).bearer_auth(&token).send().await?;
            anyhow::Ok(response.error_for_status()?)
        };
        let profile: Profile = read(&endpoints.userinfo_endpoint).await?.json().await?;
        // The profile only has the email people make public, without saying if it's verified
        let emails = format!("{}/emails", endpoints.userinfo_endpoint);
        let emails: Vec<Email> = read(&emails).await?.json().await?;
        let email = emails.into_iter().find(|email| email.primary);
        anyhow::Ok(UserInfo {
            sub: profile.id.to_string(),
            email_verified: email.as_ref().is_some_and(|email| email.verified),
            email: email.map(|email| email.email),
            name: profile.name.or(Some(profile.login)),
            picture: profile.avatar_url,
        })
    };
    match info.await {
        Ok(info) => Ok(info.keep_trusted()),
        Err(_) => Err(OidcError("Couldn't sign in with the provider")),
    }
}
