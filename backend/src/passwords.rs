//! Passwords visitors enter to open a site. Entering one sets a cookie on the site's
//! own address, which Nginx hands back to the API with every request.
//! Agents and scripts can send the password as basic auth instead.

use std::collections::HashMap;
use std::sync::LazyLock;
use std::time::{Duration, Instant};

use anyhow::{Result, anyhow};
use argon2::Argon2;
use argon2::password_hash::phc::PasswordHash;
use argon2::password_hash::{PasswordHasher, PasswordVerifier};
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use chrono::{TimeDelta, Utc};
use jsonwebtoken::{Algorithm, Validation};
use serde::{Deserialize, Serialize};
use tokio::sync::{Mutex, Semaphore};
use tokio::task::spawn_blocking;

use crate::auth::{hash_secret, sign, verify};
use crate::config::Settings;

pub const PASS_LIFETIME: TimeDelta = TimeDelta::days(30);
// Keeps a pass from ever working as another of the API's tokens, or the reverse
const PASS_AUDIENCE: &str = "redoost:site";

// Each one takes 19 MiB and most of a core, so visitors can't start many at once
static HASHING: Semaphore = Semaphore::const_new(2);

pub async fn hash(password: String) -> Result<String> {
    let _turn = HASHING.acquire().await?;
    let hash = spawn_blocking(move || Argon2::default().hash_password(password.as_bytes()));
    Ok(hash.await?.map_err(|error| anyhow!("{error}"))?.to_string())
}

pub async fn is_correct(password: String, hash: String) -> Result<bool> {
    let _turn = HASHING.acquire().await?;
    let check = spawn_blocking(move || {
        let hash = PasswordHash::new(&hash).map_err(|error| anyhow!("{error}"))?;
        anyhow::Ok(
            Argon2::default()
                .verify_password(password.as_bytes(), &hash)
                .is_ok(),
        )
    });
    check.await?
}

// Nginx limits the form the same way, but can't tell wrong basic auth from right
const WRONG_TRIES: u32 = 20;
const TRIES_WINDOW: Duration = Duration::from_secs(60);

struct Tries {
    started: Instant,
    wrong: u32,
    /// Digest of the right password once it was given, which is quicker to check
    right: Option<String>,
}

// By the password's hash.
// shortcut: counted per API process, move to Postgres when running many replicas
static TRIES: LazyLock<Mutex<HashMap<String, Tries>>> = LazyLock::new(Mutex::default);

/// The password in a basic `Authorization` header, whatever its username.
pub fn basic_password(authorization: &str) -> Option<String> {
    let (scheme, credentials) = authorization.split_once(' ')?;
    if !scheme.eq_ignore_ascii_case("basic") {
        return None;
    }
    let decoded = String::from_utf8(STANDARD.decode(credentials.trim()).ok()?).ok()?;
    Some(decoded.split_once(':')?.1.to_owned())
}

/// Whether the password is right, or None after too many wrong ones.
pub async fn try_password(password: String, hash: &str) -> Result<Option<bool>> {
    // Held while checking, so tries sent at once are all counted
    let mut tries = TRIES.lock().await;
    tries.retain(|_, site| site.started.elapsed() < TRIES_WINDOW);
    let site = tries.entry(hash.to_owned()).or_insert_with(|| Tries {
        started: Instant::now(),
        wrong: 0,
        right: None,
    });
    if site.wrong >= WRONG_TRIES {
        return Ok(None);
    }
    let digest = hash_secret(&password);
    if site.right.as_ref() == Some(&digest) {
        return Ok(Some(true));
    }
    let correct = is_correct(password, hash.to_owned()).await?;
    if correct {
        site.right = Some(digest);
    } else {
        site.wrong += 1;
    }
    Ok(Some(correct))
}

#[derive(Serialize, Deserialize)]
struct PassClaims {
    aud: String,
    sub: String,
    exp: i64,
    /// Digest of the password's hash, so changing the password ends every pass
    key: String,
}

/// What a visitor who entered the password carries, for this site only.
pub fn new_pass(settings: &Settings, slug: &str, password_hash: &str) -> String {
    let claims = PassClaims {
        aud: PASS_AUDIENCE.into(),
        sub: slug.into(),
        exp: (Utc::now() + PASS_LIFETIME).timestamp(),
        key: hash_secret(password_hash),
    };
    sign(settings, &claims)
}

pub fn is_valid_pass(settings: &Settings, pass: &str, slug: &str, password_hash: &str) -> bool {
    let mut validation = Validation::new(Algorithm::HS256);
    validation.set_audience(&[PASS_AUDIENCE]);
    validation.set_required_spec_claims(&["aud", "sub", "exp"]);
    verify::<PassClaims>(settings, pass, &mut validation)
        .is_some_and(|claims| claims.sub == slug && claims.key == hash_secret(password_hash))
}
