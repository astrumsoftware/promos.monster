# Deploy Convex on OCI OKE

These manifests deploy the self-hosted Convex backend and a Caddy TLS proxy behind two OKE-managed OCI Network Load Balancers (NLBs). Convex persistence uses Neon; PostgreSQL is not deployed in the Kubernetes cluster. No Helm chart or Native Ingress Controller is used.

## Traffic and database

- `https://api.rastreia.promo` resolves to the first NLB and routes through Caddy to Convex port `3210` (Convex client/API and WebSocket traffic).
- `https://auth.rastreia.promo` resolves to the second NLB and routes through Caddy to Convex port `3211` (Convex site/HTTP actions).
- Both NLBs listen on standard HTTPS port `443`, each with a different public IP. The API NLB uses the supplied reserved address `XXX.XXX.XXX.XXX`; OKE assigns a separate address to the auth NLB. Both forward TCP `443` to Caddy's TLS listener. The NLBs do not terminate TLS or route by hostname; Caddy terminates TLS and routes by hostname.
- Neon is an external managed PostgreSQL service. OKE needs outbound network access to the Neon endpoint on TCP `5432`; Convex connects over TLS. `POSTGRES_URL` is stored in the `convex-backend` Kubernetes Secret.
- Convex's S3-compatible internal storage (files, exports, snapshot imports, modules, and search indexes) is backed by five private Cloudflare R2 buckets configured in `backend.yaml` via `S3_STORAGE_*_BUCKET`, `S3_ENDPOINT_URL`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY`.
- Convex's `/convex/data` directory uses a `5Gi` OCI Block Volume claim (`oci-bv`, `ReadWriteOnce`) for `TMPDIR` / local scratch state.

## Prerequisites

1. An OKE cluster able to provision Kubernetes `Service` resources of type `LoadBalancer` as OCI NLBs, and an OCI Block Volume StorageClass named `oci-bv`.
2. The supplied reserved public IP must be available for the API NLB and compatible with its compartment/network setup. The auth NLB gets its own OKE-assigned IP. If you want that second IP to remain fixed across NLB recreation, reserve another public IP and add its IPv4 address to the `oci.oraclecloud.com/reserved-ips` annotation on `convex-auth-public`.
3. A Neon project and a database named `convex_self_hosted`. Use Neon's direct connection string and configure Convex's `POSTGRES_URL` without the database path or query string; Convex selects its own database name. Ensure the OKE subnet has outbound access to the Neon endpoint on TCP `5432`. Leave `DO_NOT_REQUIRE_SSL` unset so the backend uses TLS for Neon.
4. A TLS certificate whose SANs cover both `api.rastreia.promo` and `auth.rastreia.promo`, plus its private key.
5. OCI network security rules allowing client ingress on TCP `443` and allowing NLB-to-backend traffic and health checks as required by the OKE/NLB subnet topology. The manifests refer to the configured backend NSG. Restrict rules to the appropriate sources where possible.
6. Cloudflare R2 buckets and an R2 API Token (Object Read & Write):
   - Create five private R2 buckets for Convex internal storage:
     - `rastreia-convex-files`
     - `rastreia-convex-exports`
     - `rastreia-convex-snapshot-imports`
     - `rastreia-convex-modules`
     - `rastreia-convex-search`
   - Create one public R2 bucket for mirrored offer/monitor images (for example `rastreia-promo-images`) and connect the custom domain `i.rastreia.promo` to it in Cloudflare R2.
7. `kubectl` configured for the cluster. No Helm or Native Ingress Controller installation is required.

## Configure and apply

1. The backend ConfigMap sets `INSTANCE_NAME=convex-rastreia-promo`, so Convex connects to the Neon database `convex_rastreia_promo` (hyphens in the instance name become underscores). Create that database if it does not already exist. One option is to use `psql` with Neon's direct connection string:

   ```sh
   NEON_CONNECTION_STRING="$(python3 -c 'import getpass; print(getpass.getpass("Neon direct connection string: "), end="")')"
   psql "$NEON_CONNECTION_STRING" -c 'CREATE DATABASE convex_rastreia_promo'
   unset NEON_CONNECTION_STRING
   ```

   If the database already exists, the command may report that; do not drop or recreate a database containing data. If you prefer a different database name, change `INSTANCE_NAME` in `backend.yaml` to the matching Convex instance name.

2. Create the namespace and backend Secret. Paste the full Neon connection string and Cloudflare R2 credentials at the prompts. The command strips the database path and query parameters for `POSTGRES_URL`, as required by the self-hosted Convex backend. It also creates a persistent instance secret; retain that value when updating the Kubernetes Secret.

   ```sh
   kubectl apply -f deploy/oke/namespace.yaml

   NEON_CONNECTION_STRING="$(python3 -c 'import getpass; print(getpass.getpass("Neon direct connection string: "), end="")')"
   POSTGRES_URL="$(printf '%s' "$NEON_CONNECTION_STRING" | python3 -c 'import sys; from urllib.parse import urlsplit; u = urlsplit(sys.stdin.read().strip()); print(f"{u.scheme}://{u.netloc}")')"
   INSTANCE_SECRET="$(openssl rand -hex 32)"
   CF_ACCOUNT_ID="$(python3 -c 'import getpass; print(getpass.getpass("Cloudflare Account ID: "), end="")')"
   AWS_ACCESS_KEY_ID="$(python3 -c 'import getpass; print(getpass.getpass("R2 Access Key ID: "), end="")')"
   AWS_SECRET_ACCESS_KEY="$(python3 -c 'import getpass; print(getpass.getpass("R2 Secret Access Key: "), end="")')"
   S3_ENDPOINT_URL="https://${CF_ACCOUNT_ID}.r2.cloudflarestorage.com"

   kubectl create secret generic convex-backend \
     --namespace rastreia-promo \
     --from-literal=POSTGRES_URL="$POSTGRES_URL" \
     --from-literal=INSTANCE_SECRET="$INSTANCE_SECRET" \
     --from-literal=INSTANCE_NAME="convex-rastreia-promo" \
     --from-literal=S3_ENDPOINT_URL="$S3_ENDPOINT_URL" \
     --from-literal=AWS_ACCESS_KEY_ID="$AWS_ACCESS_KEY_ID" \
     --from-literal=AWS_SECRET_ACCESS_KEY="$AWS_SECRET_ACCESS_KEY"
   unset NEON_CONNECTION_STRING POSTGRES_URL INSTANCE_SECRET CF_ACCOUNT_ID AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY S3_ENDPOINT_URL
   ```

   This command is for the initial Secret creation. Store the Neon connection string, R2 credentials, and generated `INSTANCE_SECRET` securely. If updating an existing Secret later, preserve its current `INSTANCE_SECRET` and `POSTGRES_URL` rather than generating new ones — for example, patch only the R2 keys into the existing Secret:

   ```sh
   kubectl create secret generic convex-backend \
     --namespace rastreia-promo \
     --from-literal=POSTGRES_URL="$(kubectl get secret convex-backend -n rastreia-promo -o jsonpath='{.data.POSTGRES_URL}' | base64 -d)" \
     --from-literal=INSTANCE_SECRET="$(kubectl get secret convex-backend -n rastreia-promo -o jsonpath='{.data.INSTANCE_SECRET}' | base64 -d)" \
     --from-literal=INSTANCE_NAME="convex-rastreia-promo" \
     --from-literal=S3_ENDPOINT_URL="https://<CLOUDFLARE_ACCOUNT_ID>.r2.cloudflarestorage.com" \
     --from-literal=AWS_ACCESS_KEY_ID="<R2_ACCESS_KEY_ID>" \
     --from-literal=AWS_SECRET_ACCESS_KEY="<R2_SECRET_ACCESS_KEY>" \
     --dry-run=client -o yaml | kubectl apply -f -
   ```

3. Create the TLS Secret. Both hostnames must be covered by the certificate; include the full certificate chain in `fullchain.pem`:

   ```sh
   kubectl create secret tls convex-ingress-tls \
     --namespace rastreia-promo \
     --cert=fullchain.pem \
     --key=privkey.pem
   ```

4. Apply the resources and wait for workloads and NLB provisioning:

   ```sh
   kubectl apply -k deploy/oke
   kubectl rollout restart deployment/convex-backend -n rastreia-promo
   kubectl rollout status deployment/convex-backend -n rastreia-promo --timeout=10m
   kubectl rollout status deployment/convex-edge -n rastreia-promo --timeout=10m
   kubectl get pods,pvc,svc -n rastreia-promo
   ```

   Check `kubectl describe svc convex-api-public convex-auth-public -n rastreia-promo` and the OCI Console if NLB provisioning is pending or reports an error. The API Service uses the reserved IP; the auth Service receives a distinct OKE-assigned IP. The auth IP is dynamically assigned and can change if its Service/NLB is recreated; reserve another public IP and add it to `convex-auth-public` if it must remain stable.

5. Create DNS `A` records after both Services have external addresses:

   ```sh
   kubectl get svc convex-api-public convex-auth-public -n rastreia-promo
   ```

   Point `api.rastreia.promo` to the external IP of `convex-api-public` and `auth.rastreia.promo` to the different external IP of `convex-auth-public`. Both use standard HTTPS URLs without custom ports.

6. Check the backend log and generate an admin key:

   ```sh
   kubectl logs -n rastreia-promo deploy/convex-backend
   kubectl exec -it -n rastreia-promo deploy/convex-backend -- ./generate_admin_key.sh
   ```

   The backend log should report `Connected to Postgres`. Use the admin key and `https://api.rastreia.promo` with the Convex CLI to deploy the app's functions. Keep the key in a secret manager; it grants administrative access.

## Image CDN (`@convex-dev/r2` & `i.rastreia.promo`)

The Kubernetes `convex-backend` Secret and ConfigMap configure Convex's internal S3 storage buckets (`S3_STORAGE_*`). External offer and price monitor image mirroring uses the `@convex-dev/r2` Convex component, which reads its configuration from Convex deployment runtime environment variables rather than pod env vars.

1. Set the R2 runtime variables on the Convex deployment from `packages/backend`:

   ```sh
   cd packages/backend
   bunx convex env set R2_BUCKET "rastreia-promo-images"
   bunx convex env set R2_ENDPOINT "https://<CLOUDFLARE_ACCOUNT_ID>.r2.cloudflarestorage.com"
   bunx convex env set R2_ACCESS_KEY_ID "<R2_ACCESS_KEY_ID>"
   bunx convex env set R2_SECRET_ACCESS_KEY "<R2_SECRET_ACCESS_KEY>"
   bunx convex env set R2_PUBLIC_URL "https://i.rastreia.promo"
   ```

2. Push Convex functions and (optionally) backfill existing offers and price monitors to serve images from `https://i.rastreia.promo`:

   ```sh
   cd packages/backend
   bunx convex dev --once
   bunx convex run imageStorage:backfillExternalImagesInternal '{"batchSize":100}'
   ```

## TLS renewal

When renewing the certificate, update the TLS Secret and restart Caddy so it loads the new certificate:

```sh
kubectl create secret tls convex-ingress-tls \
  --namespace rastreia-promo \
  --cert=fullchain.pem \
  --key=privkey.pem \
  --dry-run=client -o yaml | kubectl apply -f -
kubectl rollout restart deployment/convex-edge -n rastreia-promo
```

## Neon migration and persistence

- Switching from an existing PostgreSQL deployment to Neon does not migrate data automatically. Back up/export the existing Convex data and follow the Convex self-hosting migration process before pointing the backend at Neon. Redeploy existing Convex functions after switching databases.
- Applying this Kustomize bundle no longer creates the in-cluster PostgreSQL StatefulSet. If you already applied an earlier version, the old Service and StatefulSet are not automatically deleted when removed from Kustomize. Verify backups and Neon data before removing the old objects; do not delete its PVC until you are certain the data is no longer needed.
- Keep the Convex filesystem claim mounted at `/convex/data`; Convex uses it for local state and file-backed data.
- The manifests use `ghcr.io/convex/convex-backend:latest` to match the existing Compose setup. For reproducible releases, replace `latest` with a tested backend version and upgrade deliberately.
- The backend uses one replica and a `Recreate` strategy because it has a single `ReadWriteOnce` filesystem claim and represents one Convex instance.
- The Convex app's runtime environment (for example `SITE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and the `@convex-dev/r2` image CDN variables `R2_BUCKET`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_URL`) is separate from the backend infrastructure settings. Configure those on the Convex deployment with the Convex CLI as appropriate for the app.
