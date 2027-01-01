use sqlx::{PgExecutor, Postgres};

pub type Pool = sqlx_otel::Pool<Postgres>;

/// A pooled connection or a transaction, which sqlx-otel wraps in types with nothing in common.
pub trait Connection: Send {
    fn with_operation(&mut self, operation: &str, table: &str) -> impl PgExecutor<'_>;
}

impl Connection for sqlx_otel::PoolConnection<Postgres> {
    fn with_operation(&mut self, operation: &str, table: &str) -> impl PgExecutor<'_> {
        sqlx_otel::PoolConnection::with_operation(self, operation, table)
    }
}

impl Connection for sqlx_otel::Transaction<'_, Postgres> {
    fn with_operation(&mut self, operation: &str, table: &str) -> impl PgExecutor<'_> {
        sqlx_otel::Transaction::with_operation(self, operation, table)
    }
}
