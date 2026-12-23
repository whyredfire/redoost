mod common;

use common::{empty_database, serial};
use redoost_api::config::Settings;
use sqlx::PgPool;

async fn tables(db: &PgPool) -> Vec<String> {
    sqlx::query_scalar(
        "SELECT tablename::text FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
    )
    .fetch_all(db)
    .await
    .unwrap()
}

#[tokio::test]
async fn migrations_create_the_schema_once() {
    let _serial = serial().await;
    let db = empty_database(&Settings::from_env().unwrap()).await;

    redoost_api::migrate(&db).await.unwrap();
    let created = tables(&db).await;
    // Running again changes nothing
    redoost_api::migrate(&db).await.unwrap();

    assert_eq!(tables(&db).await, created);
    for table in [
        "api_token",
        "cli_login",
        "deployment",
        "discarded_folder",
        "identity",
        "slug_offer",
        "users",
        "version",
    ] {
        assert!(
            created.iter().any(|name| name == table),
            "{table} in {created:?}"
        );
    }
}

#[tokio::test]
async fn native_schema_keeps_existing_rows() {
    let _serial = serial().await;
    let db = empty_database(&Settings::from_env().unwrap()).await;
    sqlx::migrate!().run_to(4, &db).await.unwrap();
    // Rows as they were written before: hex user IDs and scopes as a JSON list
    sqlx::raw_sql(
        "INSERT INTO users (id, provider, subject, created_at)
             VALUES ('0123456789abcdef0123456789abcdef', 'google', 'subject', now());
         INSERT INTO api_token (id, name, secret_hash, user_id, source, scopes, created_at)
             VALUES ('token', 'CI', 'hash', '0123456789abcdef0123456789abcdef', 'manual',
                     '[\"read\", \"publish\"]', now());
         INSERT INTO deployment (slug, state, file_count, total_size, spa, created_at,
                                 locked_until, owner_id, storage_size, version_count)
             VALUES ('brave-otter-1a2b', 'ready', 1, 1, true, now(), now(),
                     '0123456789abcdef0123456789abcdef', 1, 1);",
    )
    .execute(&db)
    .await
    .unwrap();

    redoost_api::migrate(&db).await.unwrap();

    let (owner, scopes): (String, Vec<String>) = sqlx::query_as(
        "SELECT deployment.owner_id::text, api_token.scopes::text[]
         FROM deployment JOIN api_token ON api_token.user_id = deployment.owner_id",
    )
    .fetch_one(&db)
    .await
    .unwrap();
    assert_eq!(owner, "01234567-89ab-cdef-0123-456789abcdef");
    assert_eq!(scopes, ["read", "publish"]);
    // Users from before other providers keep their account
    let identity: (String, String) =
        sqlx::query_as("SELECT subject, user_id::text FROM identity WHERE provider = 'google'")
            .fetch_one(&db)
            .await
            .unwrap();
    assert_eq!(identity, ("subject".into(), owner));
}
