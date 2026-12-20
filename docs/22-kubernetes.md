# Kubernetes

[← Back to Index](../CLAUDE.md)

---

Two ways to deploy, both using the same image and environment variables as the Docker setup, so everything in `.env.example` works here too:

- **Helm**: the chart in `charts/tududi`. It creates the Deployment, Service, uploads volume, Secrets and optional Ingress, generates the admin password and session secret for you, and can run a small PostgreSQL alongside for a quick try.
- **Plain manifests**: `docs/examples/kubernetes/` has a Deployment, a Service, an Ingress, an uploads volume and a Secret to copy and adjust with `kubectl apply -k`.

tududi runs on PostgreSQL only. Normally that database lives outside the app's pod: a managed service, a server on your network, or an operator-run cluster.

## Helm

```bash
helm install tasks ./charts/tududi -n tasks --create-namespace -f my-values.yaml
```

### External PostgreSQL

Pick one of three ways to hand the chart the database. A full URL:

```yaml
database:
  url: postgres://tududi:secret@db.example.com:5432/tududi?sslmode=require
```

Host and credentials:

```yaml
database:
  host: db.example.com
  port: 5432
  name: tududi
  user: tududi
  password: secret
  ssl: "true"                    # "" follows sslmode in the URL
  sslRejectUnauthorized: true    # false only for self-signed certificates
```

Or a Secret you already manage (External Secrets, Sealed Secrets, a cloud operator), so no password goes into your values file:

```yaml
database:
  existingSecret: tasks-db
  existingSecretUrlKey: uri          # the key holding the full URL
  # or, with database.host set, the key holding just the password:
  # existingSecretPasswordKey: password
```

The database may be empty: the first start creates the schema. The user needs to own the database (or have `CREATE` on it). Network policies and firewalls must let the pod reach port 5432. The chart refuses to render without a database and says what to set.

### Bundled PostgreSQL

`--set postgresql.enabled=true` runs `postgres:16-alpine` as a one-replica StatefulSet with its own volume and a generated password. It is fine for trying the app out. For data you care about, use a managed database or an operator such as CloudNativePG, and back it up.

### Other values

```yaml
auth:
  adminEmail: you@example.com
  adminPassword: ""        # empty: generated once, printed by the install notes
  sessionSecret: ""        # empty: generated once and kept across upgrades
  existingSecret: ""       # or your own Secret with TUDUDI_USER_EMAIL, TUDUDI_USER_PASSWORD, TUDUDI_SESSION_SECRET

ingress:
  enabled: true
  className: nginx
  hosts:
    - host: tasks.example.com
      paths: [{ path: /, pathType: Prefix }]
  tls:
    - secretName: tasks-tls
      hosts: [tasks.example.com]

config:
  baseUrl: ""              # empty: taken from the first ingress host
  trustProxy: "1"

image:
  repository: docker.io/chrisvel/tududi   # or your own build of this fork
  tag: ""                                 # defaults to the chart's appVersion

extraEnvFrom:              # OIDC, SMTP, LLM keys and anything else from .env.example
  - secretRef:
      name: tasks-extra
```

`helm show values ./charts/tududi` lists everything. `helm test tasks -n tasks` checks that the service answers `/api/health`.

The generated Secrets and the uploads volume carry `helm.sh/resource-policy: keep`, so `helm uninstall` leaves them (and your sign-in and files) in place. Delete them by hand to start over.

## Plain manifests

```bash
cp -r docs/examples/kubernetes tududi-k8s && cd tududi-k8s
cp secret.example.yaml secret.yaml   # fill in DATABASE_URL, the admin user and session secret
# change tududi.example.com in ingress.yaml and deployment.yaml
kubectl apply -k .
```

The first start creates the schema in the (empty) database, so give it a minute or two before the pod turns ready.

## Things to know

**Bring a PostgreSQL.** tududi needs `DATABASE_URL` in the Secret and refuses to start without it. A managed database (RDS, Cloud SQL, Azure, DigitalOcean) is the least work. In the cluster, run it as a StatefulSet on block storage (local-path, Longhorn or a cloud disk), for example with the CloudNativePG operator or the Bitnami chart, and point `DATABASE_URL` at its service. Uploads are plain files, so they can live anywhere.

**Run one replica.** The schedulers (reminders, recurring tasks, Telegram) run inside the app. They coordinate through PostgreSQL advisory locks, but one pod is the simple setup. The Deployment uses `replicas: 1` and the `Recreate` strategy so the old pod stops before the new one starts. Keep the chart's `replicaCount` at 1 too. If you need more than one web pod, split web and worker like `docs/examples/docker-compose.hosted.yml` does (`DISABLE_SCHEDULER=true` and `DISABLE_TELEGRAM=true` on the web pods).

**Coming from 1.x on SQLite.** The manifests no longer mount `/app/db`. Move your data first with [30-moving-to-postgres.md](30-moving-to-postgres.md): export on 1.x, then import into the 2.0 deployment.

**Behind an ingress.** Set `TUDUDI_TRUST_PROXY` to the number of proxies in front of the pod (`1` for a plain ingress controller) so rate limiting and logs see real client IPs. Put your public URL in `TUDUDI_ALLOWED_ORIGINS`. ingress-nginx limits request bodies to 1 MB by default, which is why `ingress.yaml` raises it for attachments.

**Volume permissions.** The image starts as root, fixes the ownership of `/app/uploads`, then drops to uid 1001. On NFS exports with `root_squash` that ownership change fails and the pod crashes on start. In that case run as 1001 from the start with `securityContext.runAsUser: 1001` and skip the entrypoint with `command: ["dumb-init", "--", "/app/backend/cmd/start.sh"]` (in the chart: `runAsRoot: false`). The volume has to be writable by uid 1001 for this.

**Upgrades.** Pin an image tag and read the release notes before bumping it. Take a `pg_dump` before you bump it (see [backups.md](backups.md)); pending migrations run on start. Upgrading from 1.x to 2.0 on PostgreSQL: run the final 1.x release once first.

**Backups.** Back up the database with your provider's snapshots or a `pg_dump` CronJob (`scripts/pg-backup.sh` does the dump and pruning), and the uploads volume with your storage tooling. Per-user JSON exports work too: `POST /api/v1/backup/export` with an API token, then `GET /api/v1/backup/<uid>/download` and copy the file somewhere off the cluster.
