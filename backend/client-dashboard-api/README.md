# Lexocrates client dashboard API

This service exposes `GET /api/client-dashboard`. It verifies the supplied Mattermost session on every request, derives the normalized email from Mattermost, checks for an enabled ERPNext user, and queries LPO Jobs, Projects, and Tasks with server-owned filters. The dashboard's LPO Operations section is derived from the LPO Operation fields inside each authorized LPO Job. Tasks are reachable only through the already-authorized Project names; the endpoint never accepts an email, project, customer, or ERPNext user from the mobile client.

## Run

Use Node.js 22.11 or newer. Copy `.env.example` to `.env` outside source control, insert credentials for a dedicated read-only ERPNext integration user, load those values into the process environment, and run:

```sh
npm run check
npm start
```

The service binds to `127.0.0.1:8787` by default. Put it behind an HTTPS reverse proxy. The mobile configuration currently targets `https://portal.lexocrates.com/api/client-dashboard`, so that origin must route the exact path to this process or `ClientDashboardApiUrl` must be changed before building the app.

Example NGINX route:

```nginx
limit_req_zone $binary_remote_addr zone=client_dashboard_rate:10m rate=5r/s;
limit_conn_zone $binary_remote_addr zone=client_dashboard_connections:10m;

location = /api/client-dashboard {
    limit_req zone=client_dashboard_rate burst=10 nodelay;
    limit_conn client_dashboard_connections 5;
    proxy_pass http://127.0.0.1:8787;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Mattermost-Token $http_x_mattermost_token;
}
```

Keep the environment file outside the repository with permissions restricted to the service account. Do not include request headers in reverse-proxy or application logs.

### ERPNext schema configuration

The repository does not contain a live ERPNext metadata export, so the LPO Operation fields inside `LPO Job` are deliberately deployment-configurable. The supplied candidate defaults are:

```dotenv
ERPNEXT_LPO_JOB_OPERATION_USER_FIELD=client_user
ERPNEXT_LPO_JOB_OPERATION_TITLE_FIELD=operation_title
```

Before deployment, inspect ERPNext Customize Form or DocType metadata and verify that `LPO Job.client_user` links to `User` using the same normalized email as the Mattermost account, and that the LPO Operation section fields exist on `LPO Job`. If the real operation title or user field differs, set `ERPNEXT_LPO_JOB_OPERATION_TITLE_FIELD` or `ERPNEXT_LPO_JOB_OPERATION_USER_FIELD` to the verified name. The service validates field-name syntax, uses it only in its fixed allowlist construction, and keeps the mobile response fields named `client_user` and `operation_title`.

The legacy `ERPNEXT_LPO_OPERATION_*` and `ERPNEXT_LPO_ENGAGEMENT_*` variable names are still accepted for compatibility, but new deployments should use the `ERPNEXT_LPO_JOB_OPERATION_*` names.

The current server contract also assumes `Project.custom_client_user` and the standard `Task.project` Link to Project. Every presentation field in the fixed allowlists is likewise based on the supplied candidate schema and is not live-verified: this includes the LPO Job operation section, Project, and Task title, status, workflow, assignment, date, progress, client, matter type, and channel fields. Frappe rejects a list request when a requested field does not exist, so inspect the deployed DocType metadata and confirm every field in `JOB_FIELDS`, `JOB_OPERATION_FIELDS`, `PROJECT_FIELDS`, and `TASK_FIELDS` before enabling the endpoint. If an LPO Job operation section field differs, update its server-side allowlist/mapping; never accept field names from the mobile client. Do not remove or weaken an ownership filter to work around a schema mismatch.

`ERPNEXT_TASK_PROJECT_CHUNK_SIZE` controls how many authorized Project names are included in each Task `in` filter. The service deduplicates Project names and returned record names and applies `ERPNEXT_MAX_RECORDS` as one global Task cap across all chunks.

If the verified Task DocType has a Mattermost channel field, set `ERPNEXT_TASK_CHANNEL_FIELD` to its exact field name. Leave it empty otherwise. The gateway will request that field only when configured and normalize it to `mattermost_channel_id` for the mobile contract.

All resource responses use fixed field allowlists. A record must contain a non-empty `name`, and Task records must also contain a non-empty authorized `project`. Null or missing optional ERPNext values are omitted rather than forwarded as inconsistent `null` values; unexpected non-null field types fail the request with a safe upstream-response error.

## ERPNext permissions

Create a dedicated role such as `Lexocrates Dashboard Reader` and assign it only to the integration user that owns the API key. In Role Permission Manager grant permlevel 0 **Read** permission for:

- User
- LPO Job
- Project
- Task

Do not grant Create, Write, Delete, Submit, Cancel, Amend, Share, Export, or Administrator. Customer/Client read permission is not required by the current endpoint because it returns the `client` link value without fetching the linked document. Add it only if a later response needs Customer fields.

## HTTP checks

Keep tokens in shell variables so they are not pasted repeatedly into command history:

```sh
export API_URL=https://portal.lexocrates.com
export CLIENT_A_TOKEN='replace-with-client-a-mattermost-token'
export CLIENT_B_TOKEN='replace-with-client-b-mattermost-token'

curl --fail-with-body "$API_URL/api/client-dashboard" \
  -H "X-Mattermost-Token: $CLIENT_A_TOKEN"

curl --fail-with-body "$API_URL/api/client-dashboard?email=client-b@example.com" \
  -H "X-Mattermost-Token: $CLIENT_A_TOKEN"

curl --include "$API_URL/api/client-dashboard" \
  -H 'X-Mattermost-Token: invalid-or-expired-token'
```

The first response must contain only Client A records. The second must return the same Client A scope because query parameters are ignored. Invalid or expired tokens return 401, an unmatched/disabled ERPNext user returns 403, and upstream failures return a safe 502.

In Postman create one GET request to the same URL with a single `X-Mattermost-Token` header. Duplicate the request into Client A, Client B, invalid-token, and no-ERPNext-user cases. Do not add email, customer, ERPNext user, or Mattermost user ID inputs.

## Two-account mobile test

1. Create enabled ERPNext Users whose names exactly match the two Mattermost account emails.
2. After verifying the deployed field names, create at least one LPO Job and Project for each user using the configured User links; fill the LPO Operation section on each LPO Job with visibly different values.
3. Create Tasks linked through each user's authorized Projects and include at least one Task under the other user's Project as an isolation check.
4. Ensure each account belongs to any Mattermost channel referenced by `mattermost_channel_id`.
5. Sign in as Client A, open Dashboard, pull to refresh, verify only A records and Tasks under A Projects, and open A's linked channel.
6. Sign out completely, sign in as Client B, repeat the checks, and verify no A record appears.
7. Disable B's ERPNext User and verify the safe linked-account error; then re-enable it.
8. Stop ERPNext temporarily or point a staging deployment at an unavailable upstream and verify the safe retry state.

## Security boundary

The mobile app contains only the public dashboard API origin. ERPNext credentials are read only from this service's process environment. The endpoint accepts no identity/filter input other than the Mattermost session token, verifies that token against `/api/v4/users/me` on every request, applies fixed field allowlists, scopes Tasks through the verified user's Project results, sends `Cache-Control: no-store`, and enforces HTTPS for upstream and production-facing traffic.
