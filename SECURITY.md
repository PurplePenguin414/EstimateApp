# Security Policy

## Supported versions

Only the latest commit on the `main` branch is supported. This is a personal, self-hosted project maintained by one person. Fixes go to `main` and are not backported.

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Use GitHub's private reporting instead: open this repository's **Security** tab and choose **Report a vulnerability**. Please include what you found, the steps to reproduce it, and the commit or version you tested.

This is a single-maintainer project, so no response time is promised, but reports are read and taken seriously.

## What NextWave Estimator protects

A contractor tool that splits one estimate into a materials invoice and a labor invoice, with an internal profit calculator and a leads tracker.

It uses:

- a single-user login and a session cookie
- QuickBooks OAuth tokens, stored and refreshed by the app
- customer names, estimates and invoice data

## If you self-host this app

- Serve it only over HTTPS, behind a reverse proxy.
- Never commit your `.env` file. Copy `.env.example` and fill in your own values.
- Use a long random `SESSION_SECRET`, and change any default or first-run credentials immediately.
- Treat API keys and tokens like passwords. If one is exposed, replace it.
- Keep the app's data folder and backups private.
