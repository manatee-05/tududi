# tududi Helm chart

Deploys this fork of tududi ("Tasks") on Kubernetes: a Deployment, a Service, a volume for uploads, Secrets for the admin account and database, and an optional Ingress. The app needs PostgreSQL 14+, either outside the cluster (the normal setup) or a small bundled one for trying it out.

The chart runs this fork's own image, which you build from the repository and load into the cluster. Nothing is pulled from a public registry:

```bash
docker build -t tududi-fork:2.1.7 .
kind load docker-image tududi-fork:2.1.7      # or minikube image load, k3s ctr images import
```

Then install:

```bash
# External PostgreSQL
helm install tasks ./charts/tududi -n tasks --create-namespace \
  --set database.url='postgres://tududi:secret@db.example.com:5432/tududi?sslmode=require'

# Quick try with an in-cluster PostgreSQL
helm install tasks ./charts/tududi -n tasks --create-namespace --set postgresql.enabled=true
```

The install notes print how to open the app and read the generated admin password. All the options, including database Secrets you already manage, TLS to the database, ingress, and running as a non-root user, are in [docs/22-kubernetes.md](../../docs/22-kubernetes.md) and commented in [values.yaml](values.yaml).

## Credits

This fork is based on [tududi](https://github.com/chrisvel/tududi) by Chris Veleris and the Tududi Developers (Copyright 2024, 2025 Tududi Developers), released under the MIT License. The original copyright notice and license are kept in the repository's [LICENSE](../../LICENSE) file.
