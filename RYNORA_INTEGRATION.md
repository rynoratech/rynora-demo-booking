# Rynora ↔ Reference Booking integration contract

**Phase 0/1:** AUT built and certified independently.  
**Phase 2:** Bind to Rynora using **existing** product mechanisms only (config + ops scripts under `bind/`).

## Connection points (existing Rynora interfaces)

| Concern                     | Value (defaults)                                         | Rynora mechanism                                                                                                             |
| --------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Project                     | `Reference Booking AUT`                                  | `POST /api/flows/projects/create`                                                                                            |
| AUT base URL (UI)           | `http://127.0.0.1:4810`                                  | Editor env `base_url` + flow `settings.baseUrl`                                                                              |
| AUT API URL                 | `http://127.0.0.1:4810/api`                              | Editor env `api_url` (same origin as UI)                                                                                     |
| OpenAPI                     | `http://127.0.0.1:4810/api/openapi.yaml`                 | Optional future contract/Knowledge extract                                                                                   |
| Local repository path       | `validation/reference-booking/`                          | **`project_workspaces.root_path`** via `POST …/source-repos/workspaces` — **not** `project_source_repos` (remote VCS only)   |
| Remote VCS (optional later) | GitHub/GitLab URL                                        | `project_source_repos` — required for Overview `repositoryUrl`                                                               |
| PostgreSQL                  | `127.0.0.1:55433` / db `ref_booking` / user `refbooking` | Runner `SutDatasourceConfig` (`kind: postgres`, `passwordSecretRef`) in `RYNORA_DATASOURCES` or `~/.rynora/datasources.json` |
| Environment name            | `local-ref`                                              | Editor env id + QD/Current Build free-text `environment`                                                                     |
| Build identity              | Git commit SHA of monorepo + explicit `buildId`          | Caller **SET**s Current Build later — AUT does not write Rynora tables; Phase 2 does **not** set Current Build               |

## Phase 2 bind scripts

```bash
# From validation/reference-booking/ (Rynora API + AUT must be up)
RYNORA_EMAIL=… RYNORA_PASSWORD=… node bind/bind-to-rynora.mjs --author-proof
RYNORA_EMAIL=… RYNORA_PASSWORD=… node bind/certify-bind.mjs
```

- `--author-proof` authors **at most one** Domain → Module → Business Flow → Scenario chain via normal APIs (proves FK relationship; **not** Knowledge auto-discovery).
- `bind/bind-state.local.json` is gitignored (local machine state).
- `bind/datasources.example.json` is a template — copy to `~/.rynora/datasources.json` and supply password via secret ref; never commit real passwords.

## Datasource example (SutDatasource)

```json
{
  "id": "ref-booking-local",
  "projectId": "<Reference Booking AUT project uuid>",
  "name": "Reference Booking AUT Postgres",
  "kind": "postgres",
  "host": "127.0.0.1",
  "port": 55433,
  "database": "ref_booking",
  "user": "refbooking",
  "passwordSecretRef": "REF_BOOKING_DB_PASSWORD"
}
```

Password must come from operator secrets (`ctx.secrets` / env) — not committed.

## Auth for automation (AUT)

- Login: `POST /api/auth/login` → JWT Bearer
- UI stores token in `localStorage` keys `ref_booking_token` / `ref_booking_user`
- Customer cannot call `/api/admin/*` or hard-delete bookings (403)
- Unknown booking → 404; invalid payload → 422; missing/invalid token → 401

## Known gaps (honest)

1. Local folder cannot populate `project_source_repos` / Knowledge Overview `repositoryUrl` without a remote VCS bind.
2. Knowledge compile does **not** auto-create Domain / Module / Business Flow from AUT source; Application Structure shows authored records only.
3. Repo extract / agent scan is optional and was **not** required for Phase 2 binding.
4. SutDatasource has no admin SPA — runner-side config only.

## Explicit non-goals (still)

- No full UI/API automation suite
- No Proof / QD / Freeze / Acceptance / Change Impact
- No scale-demo data inside this project
- No second runner / Knowledge engine / connector

## Phase 3A — Login Proof (certified)

One real Login automation against this AUT using existing Rynora Scenario → Flow → headless mvp → Proof compose.

```bash
RYNORA_EMAIL=… RYNORA_PASSWORD=… node bind/phase3a-login-proof.mjs
```

Credentials: project vault secrets `REF_CUSTOMER_EMAIL` / `REF_CUSTOMER_PASSWORD` (from local `.env`, never committed).
