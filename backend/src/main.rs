use std::process::ExitCode;

use anyhow::Result;
use clap::Parser;
use redoost_api::config::Settings;
use redoost_api::logs::{self, LogFormat};
use redoost_api::{AppState, app, cleanup, deployments, migrate, setup_bucket};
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
    logs::subscriber(format, level, std::io::stdout).init();
    // Otherwise panics are printed as several lines of plain text
    std::panic::set_hook(Box::new(|panic| tracing::error!("{panic}")));
    match run(command, settings).await {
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
            migrate(&state.db).await?;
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
