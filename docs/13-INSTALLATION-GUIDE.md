# RentTrack: Installation and Configuration Guide

**Course:** AI-Driven Software Engineering, BSCS-4A, Naga College Foundation
**Live application:** https://renttrack-qqmq.onrender.com
**Source code:** https://github.com/Ken-Molata/rentrack

## 1. Introduction

This guide explains how to install, configure and run RentTrack on a local computer, how to test it, and how to
deploy it online using free services. No paid service or paid API is needed at any step.

## 2. System Requirements

### 2.1 Hardware

| Item | Minimum |
|---|---|
| Processor | Dual core, 2 GHz |
| Memory | 4 GB RAM (8 GB recommended) |
| Free disk space | 2 GB |
| Internet | Needed to download the packages and for online deployment |

### 2.2 Software

| Software | Version | Purpose |
|---|---|---|
| Node.js | 20 or later | Runs the application |
| PostgreSQL | 15 or later, with the `psql` command | Database |
| Git | Any recent version | Downloads the source code |
| Python | 3.8 or later | Optional; only for shifting the demo dates to today |
| Web browser | Chrome, Edge, Firefox or Safari, current version | Uses the application |

On Windows, run the commands in **Git Bash**, which is installed with Git, because the database reset script is a
Bash script. Make sure the PostgreSQL `bin` folder is in the system PATH so that `psql` and `createdb` work.

## 3. Local Installation

### Step 1. Download the source code

```bash
git clone https://github.com/Ken-Molata/rentrack.git
cd rentrack
```

### Step 2. Create the database

```bash
createdb -U postgres renttrack
```

If PostgreSQL asks for a password, enter the one set when PostgreSQL was installed.

### Step 3. Create the environment file

```bash
cp .env.example .env
```

Open `.env` in a text editor and set the values below.

| Variable | Example value | Meaning |
|---|---|---|
| DATABASE_URL | postgresql://postgres:postgres@localhost:5432/renttrack | Connection to the local database. Replace the second `postgres` with the actual password. |
| APP_URL | http://localhost:3000 | Address of the application |
| SESSION_SECRET | 64 random characters | Secret used to protect sign in sessions |
| TZ | Asia/Manila | Time zone used for all dates and day counts |
| UPLOAD_DIR | ./storage/uploads | Folder for uploaded files |
| MAX_UPLOAD_MB | 5 | Largest allowed upload |
| OCR_ENABLED | false | Leave as false |
| SMTP_URL | (empty) | Leave empty. Reset emails are then printed in the server console, and the administrator can show a password reset link on screen. |
| JOBS_ENABLED | true | Turns on the scheduled jobs |

A random secret can be made with this command:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The `.env` file holds private settings. It must never be uploaded to GitHub.

### Step 4. Install the packages

```bash
npm install
```

### Step 5. Load the database and demo data

```bash
npm run db:reset
```

This creates all tables and loads the synthetic demo data, then applies the migrations in `db/migrations/`. The
demo data is a snapshot of December 10, 2026. To move every demo date so that this snapshot day becomes today, use
`npm run db:reset:today` instead (requires Python).

### Step 6. Build and start the application

```bash
npm run build
```

```bash
npm run serve
```

Open http://localhost:3000 in a browser.

### Step 7. Start the scheduled jobs (optional)

In a second terminal window:

```bash
npm run jobs
```

The jobs release expired unit holds, end expired sessions, mark overdue charges and send lease, payment and permit
reminders. A single job can be run by hand, for example `npm run job -- holds`.

## 4. Demo Accounts

Every demo account uses the password **Demo@2026!**

| Email | Role |
|---|---|
| admin@renttrack.demo | System Administrator |
| pm@renttrack.demo | Property Manager |
| leasing@renttrack.demo | Leasing Officer |
| finance@renttrack.demo | Finance Officer |
| compliance@renttrack.demo | Compliance Officer |
| frontdesk@renttrack.demo | Front Desk |
| juan@johnscoffee.demo | Vendor (John's Coffee, Unit 104) |
| ramon@techhaven.demo | Vendor (Tech Haven, good standing) |
| ana@bicolpili.demo | Applicant (more information needed) |

The complete list is in `docs/01-SETUP-GUIDE.md`, section 4.4. All names and numbers are synthetic.

## 5. Running the Tests

| Command | What it checks |
|---|---|
| `npm run typecheck` | The TypeScript code compiles without errors |
| `npm test` | Unit tests for business rules |
| `npm run db:reset` then `npm run test:e2e` | End to end acceptance and responsive tests in a browser. The application must be running. |

The end to end tests need the Playwright browser, which can be installed once with `npx playwright install chromium`.
The results of the final run are in `docs/10-TESTING-REPORT.md`.

## 6. Online Deployment (Free)

### Step 1. Database on Neon

1. Create a free account at neon.tech and create a project in the Singapore region.
2. Copy the connection string with **connection pooling turned off** (the host name must not contain `-pooler`).

### Step 2. Application on Render

1. Create a free account at render.com and connect the GitHub account.
2. Choose **New**, then **Blueprint**, and select the repository. Render reads `render.yaml`.
3. Paste the Neon connection string as `DATABASE_URL` when asked.
4. On its first start, the application loads the demo data into the empty database. Later starts only apply new
   migrations and never reset the data.

### Step 3. Scheduled jobs on GitHub Actions

1. In the GitHub repository, open **Settings**, then **Secrets and variables**, then **Actions**.
2. Add a new secret named `DATABASE_URL` with the same Neon connection string.
3. The workflow `.github/workflows/jobs.yml` runs the daily jobs at 2:00 AM Manila time and releases expired holds
   every hour. A job can also be run by hand from the **Actions** tab.

The free Render service sleeps after 15 minutes without visitors. The first visit after that takes about one minute
to load.

## 7. Troubleshooting

| Problem | Cause and solution |
|---|---|
| `psql: command not found` or `createdb: command not found` | The PostgreSQL `bin` folder is not in the PATH. Add it and open a new terminal. |
| `connection refused` on port 5432 | PostgreSQL is not running. Start the PostgreSQL service. |
| `password authentication failed` | The password in `DATABASE_URL` is wrong. Correct it in `.env`. |
| `NOTICE: table does not exist, skipping` during reset | Normal on the first load. No action needed. |
| Port 3000 is already in use | Close the other program using the port, or stop the earlier server. |
| Login fails for a demo account | Check the password `Demo@2026!`. Accounts of blocked vendors refuse login by design. |
| A demo hold or due date looks expired | The demo dates are fixed to December 10, 2026. Run `npm run db:reset:today`. |
| The live site is slow on the first visit | The free service was asleep. Wait about one minute. |

## 8. Resetting the Demo Data

To return the database to its original demo state after testing:

```bash
npm run db:reset
```

This removes all data entered during testing and loads the demo data again. On the live site, the data is reset by
running the same command with `DATABASE_URL` set to the Neon connection string.
