# Project Cockpit

A web-based tool for visualizing personnel availability and staffing saturation across projects over time.

Define who works on which project, set their monthly allocation percentage (0–100%), and see at a glance whether the project is adequately staffed — or where gaps and over-allocations occur.

## Features

- **Multi-project management** — create, switch, and delete projects via the sidebar
- **Stacked bar chart** — shows each person's FTE contribution per month, with a dashed target line for the required FTE
- **Saturation summary** — color-coded badges for average, minimum, and maximum staffing saturation
- **Editable allocation table** — inline-editable grid (persons x months); cells show a colored background fill proportional to the allocation
- **Persistent storage** — all data is saved as a JSON file on the host filesystem (no database required)
- **Demo mode** — append `?demo` to the URL to view a pre-filled example without affecting stored data
- **Responsive layout** — sidebar collapses on mobile with a hamburger toggle

## Quick Start

### With Docker Compose (recommended)

```bash
git clone <repo-url> && cd project_cockpit
docker compose up -d --build
```

The app is now running at **http://localhost:3000**.

### With Docker directly

```bash
docker build -t project-cockpit .
docker run -d \
  --name project-cockpit \
  -p 3000:3000 \
  -v ./data:/data \
  --restart always \
  project-cockpit
```

### Without Docker

Requires Node.js (v18+).

```bash
node server.js
```

The server starts on port 3000 and creates a `./data` directory for storage.

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Port the server listens on inside the container |
| `DATA_DIR` | `/data` (container) / `./data` (bare metal) | Directory where `store.json` is persisted |

### Changing the host port

Set the `PORT` environment variable on the **host side** of the port mapping. The internal container port stays at 3000.

**Option A** — `.env` file (create it in the project root):

```
PORT=8080
```

Then run:

```bash
docker compose up -d
```

**Option B** — inline:

```bash
PORT=8080 docker compose up -d
```

**Option C** — Docker run:

```bash
docker run -d -p 8080:3000 -v ./data:/data --restart always project-cockpit
```

## Data Storage

All project data is stored in a single file: `data/store.json`.

- The `data/` directory is bind-mounted from the host into the container, so the file lives on the host filesystem and survives container rebuilds.
- Writes are atomic (write to a temp file, then rename) to prevent corruption on crash.
- The `data/` directory is git-ignored.
- To back up your data, simply copy `data/store.json`.
- To reset all data, stop the container and delete `data/store.json`.

### Data format

```json
{
  "activeProjectId": "p_m2abc_xy12",
  "projects": {
    "p_m2abc_xy12": {
      "id": "p_m2abc_xy12",
      "projectName": "My Project",
      "startMonth": "2026-04",
      "endMonth": "2027-03",
      "requiredFte": 3,
      "persons": [
        {
          "id": 1,
          "name": "Alice",
          "allocations": {
            "2026-04": 100,
            "2026-05": 80
          }
        }
      ],
      "nextPersonId": 2
    }
  }
}
```

## Demo Mode

Open `http://localhost:3000/?demo` to see the app pre-filled with two sample projects and realistic staffing patterns. Demo mode runs entirely in the browser and does not read or write stored data.

## Project Structure

```
project_cockpit/
├── index.html           # Single-page HTML shell
├── style.css            # All styles (sidebar, cards, table, chart, responsive)
├── app.js               # Frontend logic (state, rendering, Chart.js, fetch API)
├── server.js            # Node.js backend (static files + REST API, zero dependencies)
├── Dockerfile           # node:22-alpine, ~50 MB compressed
├── docker-compose.yml   # Port mapping, volume mount, restart policy
├── .dockerignore
├── .gitignore
└── data/
    └── store.json       # Persisted project data (created on first save)
```

## API

The backend exposes two endpoints, both under `/api/`:

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/store` | Returns the full store as JSON (or `{}` if no data exists) |
| `PUT` | `/api/store` | Overwrites the store; request body must be valid JSON |

All other paths serve static files (`index.html`, `app.js`, `style.css`).

## Auto-Restart

The `docker-compose.yml` includes `restart: always`, which means:

- The container restarts automatically if it crashes
- The container starts automatically when Docker starts (e.g., after a host reboot)

To stop it permanently:

```bash
docker compose down
```

## Usage Guide

1. **Create a project** — click "+ New Project" in the sidebar
2. **Configure** — set the project name, start/end months, and required FTE in the settings card
3. **Add people** — click "+ Add Person", enter their name, and fill in monthly allocation percentages
4. **Read the chart** — stacked bars show total FTE per month; the dashed red line is the target. Hover for details.
5. **Check the badges** — green = saturated (>=100%), yellow = partially staffed (70–99%), red = understaffed (<70%)
6. **Switch projects** — click any project name in the sidebar
7. **Delete a project** — scroll to the bottom of a project and click "Delete this project"
