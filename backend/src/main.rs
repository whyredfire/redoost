use std::process::ExitCode;

use anyhow::Result;
use clap::Parser;
use redoost_api::config::Settings;
use redoost_api::logs::{self, LogFormat};
use redoost_api::{AppState, app, cleanup, deployments, migrate, setup_bucket, traces};
use sqlx::PgPool;
use tokio::net::TcpListener;
use tokio::signal::unix::{SignalKind, signal};
use tracing::Level;
use tracing_subscriber::util::SubscriberInitExt;

/// Redoost's API, and the jobs that run next to it.
#[derive(Parser)]
enum Command {
    /// Serve the API on port 8000
    Serve,
    /// Bring the database schema up to date, and move sites from older layouts
    Migrate,
    /// Remove expired uploads, orphaned files, and discarded folders
    Cleanup,
    /// Configure the bucket to serve sites and take uploads from browsers
    SetupBucket,
}

#[tokio::main]
async fn main() -> ExitCode {
    let command = Command::parse();
    let settings = Settings::from_env();
    // Ready before the settings are checked, so a mistake in them is logged like anything else
    let (format, level) = settings
        .as_ref()
        .map_or((LogFormat::Json, Level::INFO), |settings| {
            (settings.log_format, settings.log_level)
        });
    // Only requests are worth tracing; the jobs log what they did
    let tracer = match (&command, &settings) {
        (Command::Serve, Ok(settings)) => traces::from_env(&settings.version),
        _ => Ok(None),
    };
    let provider = tracer.as_ref().ok().and_then(Option::as_ref);
    logs::subscriber(format, level, std::io::stdout, provider).init();
    // Otherwise panics are printed as several lines of plain text
    std::panic::set_hook(Box::new(|panic| tracing::error!("{panic}")));
    if let Err(error) = &tracer {
        tracing::error!("Requests aren't traced: {error:#}");
    }
    let result = run(command, settings).await;
    // Sends the last spans, giving up after 5 seconds
    if let Some(provider) = provider
        && let Err(error) = provider.shutdown()
    {
        tracing::warn!("Couldn't send the last traces: {error}");
    }
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            tracing::error!("{error:#}");
            ExitCode::FAILURE
        }
    }
}

async fn run(command: Command, settings: Result<Settings>) -> Result<()> {
    let state = AppState::new(settings?)?;
    match command {
        Command::Serve => serve(state).await,
        Command::Migrate => {
            migrate(&PgPool::connect(&state.settings.database_url).await?).await?;
            deployments::move_root_sites(&state).await
        }
        Command::Cleanup => {
            let report = cleanup::run(&state).await?;
            tracing::info!(
                expired = report.expired,
                orphaned = report.orphaned,
                discarded = report.discarded,
                "Cleaned up"
            );
            Ok(())
        }
        Command::SetupBucket => setup_bucket::run(&state).await,
    }
}

async fn serve(state: AppState) -> Result<()> {
    let listener = TcpListener::bind("0.0.0.0:8000").await?;
    tracing::info!(address = %listener.local_addr()?, "Listening");
    axum::serve(listener, app(state))
        .with_graceful_shutdown(shutdown())
        .await?;
    Ok(())
}

// Containers are stopped with SIGTERM, so requests in flight finish first
async fn shutdown() {
    let mut terminate = signal(SignalKind::terminate()).expect("SIGTERM can be handled");
    tokio::select! {
        _ = terminate.recv() => {}
        _ = tokio::signal::ctrl_c() => {}
    }
}
