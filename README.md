<div align="center">

# LessonLab

**Build interactive lessons and see where students get stuck.**

[![Node.js](https://img.shields.io/badge/Node.js-22.12%2B-5FA04E?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![React](https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)

**[Try the live demo](https://devhonne.github.io/lessonlab/)**

[Overview](#overview) •
[How it works](#how-it-works) •
[Quick start](#quick-start) •
[Project structure](#project-structure) •
[Limits](#limits)

<img src="docs/images/insights-laptop.png" width="80%" alt="The confusion map showing one lesson block, its score and a ruler of all blocks">

</div>

---

## Table of contents

- [Overview](#overview)
- [Live demo](#live-demo)
- [How it works](#how-it-works)
- [Quick start](#quick-start)
- [Usage](#usage)
- [Project structure](#project-structure)
- [Output files](#output-files)
- [Documentation](#documentation)
- [Limits](#limits)
- [Troubleshooting](#troubleshooting)

---

## Overview

A completion rate tells a teacher that students left a lesson. It does not show which part lost them. LessonLab records how students move through each part and points to the blocks that may need work.

- **Lesson builder:** six block types, drag and drop, undo, autosave, and previews at phone, tablet and laptop widths
- **Student lesson:** no account needed, works by keyboard, reads text aloud and keeps going offline
- **Confusion map:** a score for each block, the reasons behind it, and a comparison between versions

> **Bottom line:** the map gives teachers a place to look first. It cannot prove that a student was confused, and its weights have not been tested in a study.

<p align="center">
  <img src="docs/images/builder-laptop.png" width="62%" alt="The lesson builder with a text block selected">
  <img src="docs/images/lesson-phone.png" width="24%" alt="A multiple choice question on a phone">
</p>

---

## Live demo

**[devhonne.github.io/lessonlab](https://devhonne.github.io/lessonlab/)**

GitHub Pages cannot run a server, so the demo keeps its data in your browser. It uses the same pages, answer checks and scoring as the full app. A lesson made there can be opened only in the same browser, and there is no login. Choose **Reset demo** to start again.

---

## How it works

```mermaid
flowchart LR
    A["Build a lesson"] --> B["Publish a fixed version"]
    B --> C["Student takes it"]
    C --> D[("Saved on the device")]
    D -->|"when online"| E["Server checks and stores events"]
    E --> F["Confusion map"]
    F -->|"fix and publish again"| A
```

1. **Publish:** the draft is copied to a numbered version. Later edits do not affect students.
2. **Learn:** each answer and progress update is saved on the device first, so a lost connection does not lose work.
3. **Sync:** every event has its own id. Sending it twice stores it once.
4. **Score:** the server combines four signals for each block that at least five students reached.

| Signal | Weight |
|---|---:|
| First answer was wrong | 0.40 |
| Took more than twice the expected time | 0.25 |
| Came back after moving on | 0.20 |
| Stopped there and was inactive for 24 hours | 0.15 |

---

## Quick start

### Prerequisites

- Node.js 22.12 or newer
- Git
- Google Chrome, only for the browser tests

PostgreSQL is optional. Without it, the app uses PGlite and stores its data in `data/`.

### 1. Get the code and install

```bash
git clone https://github.com/devhonne/lessonlab.git LessonLab
cd LessonLab
npm install
```

### 2. Create the settings file

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

macOS or Linux:

```bash
cp .env.example .env
```

Open `.env` and choose your own `DEMO_PASSWORD`.

### 3. Add the sample lessons and run

```bash
npm run db:seed
npm run build
npm start
```

Open `http://localhost:3000`, choose **Teacher login**, and use the email and password from `.env`.

---

## Usage

| Command | What it does |
|---|---|
| `npm run dev` | Starts the server and live-reloading pages at `http://localhost:5173` |
| `npm run build` | Builds the pages into `dist/` |
| `npm run build:demo` | Builds the GitHub Pages version into `dist-demo/` |
| `npm start` | Runs the built app at `http://localhost:3000` |
| `npm run db:migrate` | Updates the database tables |
| `npm run db:seed` | Adds a demo teacher, three lessons and sample results |
| `npm test` | Runs the unit and API tests |
| `npm run test:e2e` | Builds the app and tests it in Chrome |
| `npm run lint` | Checks the code style |

Stop the server before running a `db:` command with the built-in database, because only one process can open it.

**Using PostgreSQL:** set `DATABASE_URL` in `.env`, for example `postgres://user:password@localhost:5432/lessonlab`.

### Putting it online

[`render.yaml`](render.yaml) sets up a free server on [Render](https://render.com/), with a free PostgreSQL database from [Neon](https://neon.com/).

1. Create a Neon project in the Singapore region and copy its connection string.
2. Open the [Render setup page](https://render.com/deploy?repo=https://github.com/devhonne/lessonlab) and sign in.
3. Paste the connection string as `DATABASE_URL`, choose a `DEMO_PASSWORD`, and deploy.

The build creates the tables and adds the sample lessons. A free Render server sleeps after 15 minutes without visitors, so the first page can take about a minute to open.

On another host, set `NODE_ENV=production`, `DATABASE_URL`, `APP_ORIGIN` (the full `https://` address) and `TRUST_PROXY` (how many proxies are in front of the app).

---

## Project structure

```text
LessonLab/
├── client/
│   ├── *.html             one file for each page
│   ├── public/sw.js       opens lessons offline
│   └── src/
│       ├── builder/       store, drag, autosave, preview
│       ├── learn/         lesson, time tracking, offline queue
│       ├── insights/      confusion map in React
│       ├── demo/          stands in for the server on GitHub Pages
│       ├── library/       login and lesson list
│       ├── shared/        helpers used by several pages
│       └── styles/
├── server/
│   ├── index.js           starts the app
│   └── src/
│       ├── routes/        API addresses
│       ├── services/      publishing, passwords, scoring
│       ├── middleware/    login and input checks
│       └── db/            tables, connection, sample data
├── shared/                block rules used by browser and server
├── tests/                 unit, API and browser tests
├── render.yaml            hosting setup
└── docs/
```

---

## Output files

| Path | What it contains |
|---|---|
| `dist/` | The built pages |
| `dist-demo/` | The GitHub Pages version |
| `data/` | The local database, including uploaded images |
| `test-results/` | Screenshots and details from browser tests |

None of these are committed.

---

## Documentation

| Document | What it covers |
|---|---|
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Why each part was built this way, and ideas for later |

---

## Limits

- The score is a clue. Slow students may have been interrupted, and different students take each version.
- Answers are sent to the browser so feedback works offline. Use this for practice, not exams.
- Code runs in the student's browser, so its results are self-reported. All other answers are checked again on the server.
- YouTube videos need internet. The transcript is shown offline.
- Results in the demo account are sample data.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `Page not found` at port 3000 | Run `npm run build` first |
| The database will not open | Stop any other copy of the server |
| Offline mode does not work on a phone | Use an `https://` address. Browsers block it on plain `http://` network addresses |
| Offline mode does not work in `npm run dev` | Use `npm run build` and `npm start` |
| Browser tests cannot find Chrome | Install Google Chrome |
