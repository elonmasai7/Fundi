# Deploy Fundi with Render

Fundi includes a Render Blueprint at the repository root: [`render.yaml`](../render.yaml). It creates two independent services from the same Git repository:

1. **`fundi-web`** — a Render Static Site that builds the Vite/React PWA from `app/` and publishes `app/dist`.
2. **`fundi-api`** — a Render Python Web Service that runs the FastAPI application from the repository root, with the Python reference engine available on `PYTHONPATH`.

The PWA performs its intended device assessment locally. The API provides health, region-pack distribution, and reference-assessment endpoints. The current frontend loads the checked-in region pack files from its own static `/regions/` directory; it does not yet call the deployed API. Deploying both services does not by itself connect the frontend to the API.

## Before creating the Blueprint

- Push the complete contents of this project to a Git repository. `render.yaml` must be at the repository root, alongside `app/`, `backend/`, `engine_py/`, `regions/`, and `schemas/`.
- Confirm that the repository contains the current `render.yaml` commit.
- The frontend's build command uses `npm install` because this project does not currently include an `app/package-lock.json`; do not change it to `npm ci` unless you add and commit a lockfile.

## Create both services

1. Sign in to Render and choose **New → Blueprint**.
2. Connect the Git repository containing Fundi and select the branch to deploy.
3. Render detects the root-level `render.yaml` and previews the two services.
4. During initial Blueprint creation, provide a value for `FUNDI_CORS_ORIGINS` when prompted. Use the exact deployed Static Site origin, with no trailing slash. You may add the local development origin after a comma. For example:

   ```text
   https://fundi-web.onrender.com,http://localhost:5173
   ```

   If Render assigns a different `onrender.com` hostname, use the hostname shown in the Static Site dashboard. This is an origin list, not a secret.
5. Apply the Blueprint. Render builds and deploys the static frontend and the Python API independently.

The Blueprint pins the API to Python `3.11.18`, matching the project's Python 3.11 requirement. The frontend is built with the dependencies declared in `app/package.json`.

## Service configuration

| Service | Render type | Build command | Published path / start command |
| --- | --- | --- | --- |
| `fundi-web` | Static Site | `cd app && npm install --no-audit --no-fund && npm run build` | `app/dist` |
| `fundi-api` | Python Web Service | `pip install --disable-pip-version-check -r backend/requirements.txt` | `PYTHONPATH=.:engine_py:backend uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT` |

The API health check is `GET /health`. Useful API paths are:

- `GET https://<your-api-host>/health`
- `GET https://<your-api-host>/v1/regions`
- `GET https://<your-api-host>/v1/regions/KE/pack`
- `POST https://<your-api-host>/v1/assess`

Interactive API documentation is available at `/docs` unless disabled in a later production hardening step.

## Important deployment limitations

- **Free API service behavior:** Render Free web services spin down after 15 minutes without inbound traffic. The next request can take about a minute while the service starts. Free instances are intended for previews and hobby projects, not production-critical availability. Upgrade the API service to a paid instance before relying on it for a production service-level target.
- **No persistent user data:** The API currently reads region packs and schemas shipped in the repository and does not require a database or persistent disk. Do not add uploaded files or mutable user data to the service's local filesystem and expect them to survive restarts or redeploys.
- **Offline inference assets:** This Blueprint does not train or create model weights. The ONNX files are intentionally not included in the repository and must be generated through the documented ML pipeline and placed in `app/public/models/` before a complete photo-classification flow is available.
- **Rust WebAssembly asset:** Build the Rust WASM package using `make wasm` in a Rust-enabled environment and commit the generated frontend WASM artifacts if the deployment build does not perform that step. The static-site build command itself does not install Rust or run `wasm-pack`.
- **No automatic API wiring in the current UI:** The frontend currently reads its bundled `/regions/KE.json` and `/regions/DE.json` files. `FUNDI_CORS_ORIGINS` prepares the API for browser access, but does not create an API client or change that local-pack behavior.
- **Illustrative region values:** The bundled Kenya and Germany pack prices and partner information are marked illustrative. Verify regional prices, hazard rules, and destination partners before using them to guide real-world decisions.

## Updating a deployment

Render can automatically build a new deployment when changes are pushed to the connected branch. Keep `render.yaml` committed and treat it as the source of truth for service names, build commands, start commands, and health checks. Set or change `FUNDI_CORS_ORIGINS` in the Render service's Environment settings if the frontend hostname changes. Render only prompts for `sync: false` values during the initial Blueprint creation; update an existing service's value in the dashboard.

## Official Render references

- [Blueprint YAML reference](https://render.com/docs/blueprint-spec)
- [Render Blueprints / infrastructure as code](https://render.com/docs/infrastructure-as-code)
- [Render static sites](https://render.com/docs/static-sites)
- [Render Python version selection](https://render.com/docs/python-version)
- [Free instance limitations](https://render.com/docs/free)
