---
name: redoost
description: Publish a finished static site to a shareable address with redoost, from the command line. Use when the user wants to deploy, host, publish, or share a static site, a build folder (like dist or build), a .zip of one, or a single HTML file, or to preview one locally the way it will be served. Also use to update a site the user already published, list their sites, take a site offline or back online, or delete one.
---

# redoost

redoost publishes a static site and gives it a shareable address, with no
build step. It takes a finished site: a folder with `index.html` at its root, a
.zip of one, or a single HTML file. Build the project first if it needs it.

Published sites are public to anyone with the address, unless they have a password. Before publishing, make
sure the site holds no secrets, such as API keys, and no private data, and ask the
user if you aren't sure. Dotfiles like `.env` and `.git` are left out by themselves.

By default, files can be up to 20 MiB, sites up to 150 MiB and 2000 files, and
each account's sites up to 500 MiB in total.

## Install the CLI

If the `redoost` command isn't available, install it from npm. It needs
Node.js 20 or later:

```sh
npm install -g redoost
```

To run it once without installing, use `npx redoost <command>`, or
`bunx redoost <command>` on a machine that only has Bun.
If it's already installed, `redoost update` brings it up to date.

It uses redoost.whyredfire.dev. For another redoost, add
`--server <its address>` to every command.

## Publish a site

1. Check whether the user is signed in with `redoost whoami`. It fails if
   they aren't.
2. If not, run `redoost login` in the background, since it waits for the
   user. It prints a link right away: give it to the user, ask them to open it
   on any device and click "Continue", then wait for it to print
   "Signed in as …". The link expires after 10 minutes. Where nobody can open
   a link, as in CI, `redoost login --token <token>` signs in with an API token
   from the dashboard's settings instead, or set it as `REDOOST_TOKEN`.
3. Optionally, check the site first with `redoost preview <path> --json` in the
   background. It serves the site locally as it would be published, without
   signing in, and prints its `url`. Stop it when you're done.
4. Publish with `redoost publish <path> --description "<what it is>" --json`.
   The description is a short note, like "Pricing page draft", that helps the
   user tell their sites apart. It prints the site, including its `url` and
   `slug`.
5. Open the `url` to verify the site loads, then give the user its address.

Sites without a `404.html` are treated as single-page apps: missing paths
without a file extension serve `index.html`.

## Manage sites

- `redoost list --json` lists the user's sites, with each one's `slug`, `url`,
  `description`, and whether it's `enabled`. Use the descriptions to find the
  site the user means.
- `redoost publish <path> --update <slug> --json` replaces a site's files at
  the same address, uploading only what changed. If nothing changed, it says
  so and publishes nothing. Without `--description`, the site keeps its
  description.
- `redoost publish ... -m "<what changed>"` notes what a version changes.
- `redoost publish ... --expires <when>` makes a site go offline on its own,
  for drafts and previews: a date like `2026-12-31`, online through that day,
  or a time like `2026-12-31T18:00`; `--expires never` on an update clears it.
  `redoost expire <slug> <when>` sets it later, and `redoost expire <slug> never`
  clears it. Expired sites keep their
  files and come back when the expiry is changed.
- `redoost versions <slug>` lists the versions a site keeps, newest first, and
  `redoost rollback <slug> [version]` serves one of them again right away, the
  previous one by default. `redoost prune <slug>` deletes every version but the
  one served, to free storage.
- `redoost describe <slug> "<text>"` changes a site's description, and `""`
  clears it.
- `redoost protect <slug>` makes visitors enter a password, of 8 to 128
  characters, read from stdin: `printf %s "$PASSWORD" | redoost protect <slug>`.
  Use one the user picked or agreed to, and tell them to share it with their
  visitors. `redoost unprotect <slug>` removes it. To protect a new site from
  the start, so it's never public, pipe the password to
  `redoost publish <path> --password --json` instead. To open a protected site
  yourself, send the password as basic auth: `curl -u ":$PASSWORD" <url>`.
- `redoost disable <slug>...` takes sites offline without deleting them, and
  `redoost enable <slug>...` puts them back. Taking a site offline can take up
  to a minute to reach visitors.
- `redoost delete <slug>...` deletes one or more sites and their files, and
  fails naming any it didn't find. Confirm with the user first, listing the
  sites; it can't be undone.

Every command takes `--json` to print its result as JSON, with progress on
stderr.
