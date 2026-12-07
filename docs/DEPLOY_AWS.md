# Ayorshiftz AWS deployment

## Current deployment

The backend is deployed in **Europe (Stockholm), `eu-north-1`** in the existing AWS account.

- **API base URL:** `https://x0oflvh2f3.execute-api.eu-north-1.amazonaws.com`
- **Health check:** `/v1/health`
- **API runtime:** ECS Fargate, one task (`ayorshiftz-api`, task definition revision 3), 0.5 vCPU / 1 GB
- **Container registry:** ECR `ayorshiftz-api`, `linux/amd64` image tag `ui-backend-v2`
- **Database:** private RDS PostgreSQL 18.3, `db.t4g.micro`, database `ayorshiftz`
- **Redis:** private ElastiCache Redis, TLS enabled, one `cache.t4g.micro` node
- **Ingress:** API Gateway's AWS-managed HTTPS endpoint → VPC Link → internal ALB → ECS
- **Secrets:** AWS Secrets Manager (`ayorshiftz/production/runtime`); task execution role can read this secret
- **Logs:** CloudWatch Logs `/ecs/ayorshiftz-api`, 14-day retention
- **Stripe:** test-mode webhook endpoint registered for this API URL; signature verification tested with a delivered Stripe event
- **Email:** Resend configured; actual delivery depends on sender-domain verification and recipient restrictions
- **Sentry:** configured from the DSN in Secrets Manager
- **AI:** the Ollama provider and local `qwen3.5` model work on the development machine. The AWS task has no Ollama endpoint configured, so cloud AI requests return permission-checked plain figures until a model endpoint is hosted.

The production RDS instance is **not publicly accessible**. Its security group permits PostgreSQL traffic only from the API task security group. Redis accepts TLS connections only from the API task security group. The API tasks have public IPs for outbound image pulls and provider access, but their security group does not accept public inbound traffic; inbound requests pass through the internal ALB and API Gateway HTTPS endpoint.

The AWS account console was set to Stockholm. This is the region used for the deployed resources. If UK data residency is mandatory, the services must be rebuilt in London (`eu-west-2`) and the data migrated; AWS Stockholm is in Sweden, not the UK.

## Rebuild and deploy

From `api/`:

```bash
# Build the architecture ECS Fargate requires and push to ECR.
aws ecr get-login-password --region eu-north-1 \
  | docker login --username AWS --password-stdin 594486941117.dkr.ecr.eu-north-1.amazonaws.com
docker buildx build --platform linux/amd64 \
  -t 594486941117.dkr.ecr.eu-north-1.amazonaws.com/ayorshiftz-api:stockholm-amd64 \
  --push .

# Register a new task-definition revision and force a rolling deployment.
# Update the image reference in your task definition to the current tag or digest first.
aws ecs update-service --region eu-north-1 --cluster ayorshiftz \
  --service ayorshiftz-api --task-definition ayorshiftz-api:<revision> \
  --force-new-deployment
```

Database migrations are a separate step, run once per release with the **owner** connection:

```bash
DIRECT_DATABASE_URL='postgresql://<owner>:<password>@<private-rds-endpoint>:5432/ayorshiftz?schema=public&sslmode=require' \
DATABASE_URL="$DIRECT_DATABASE_URL" npx prisma migrate deploy
```

The RDS endpoint is private. Run migrations from a temporary machine in the VPC (for example, an ECS one-off task), not by making the database public. Do not run the app with the owner role; the application must use the `ayorshiftz_app` role so PostgreSQL RLS applies.

## Webhooks and credentials

The Stripe test webhook currently points to:

```
https://x0oflvh2f3.execute-api.eu-north-1.amazonaws.com/v1/webhooks/stripe
```

It subscribes to checkout completion, subscription created/updated/deleted, paid invoices and failed invoices. Its signing secret is in Secrets Manager and the running service has loaded it. The API Gateway URL is AWS-managed HTTPS; no custom domain is configured. The worker-only attendance read (`GET /v1/orgs/:orgId/attendance/me`) is deployed so a worker can restore their own clock state without gaining access to anyone else’s attendance.

Runtime credentials are in Secrets Manager, not the Docker image or task definition. For key rotation, update the secret and force a new ECS deployment so the task reloads its values.

## Important remaining deployment work

- **UK residency:** move from Stockholm to London if your contractual or privacy requirements require UK-only data storage.
- **Web frontend:** Next.js project is in `web/`, not deployed yet. Import the Ayorshiftz repository in Vercel, set the project root to `web`, and configure `API_URL=https://x0oflvh2f3.execute-api.eu-north-1.amazonaws.com` plus `NEXT_PUBLIC_SITE_URL` for the eventual site URL. Add a custom domain later. The Next.js web app proxies API calls server-side; do not put database or Stripe secret values into `NEXT_PUBLIC_*`.
- **Mobile app:** Expo project is in `mobile/`, not store-deployed. Firebase can host multiple app registrations in one Firebase project; register Ayorshiftz's iOS/Android apps separately when building Expo. Expo Go can be used for current development testing.
- **Ollama in cloud:** the local Qwen model is not exposed to the internet, and the production task has no model URL. Do not point production at a developer laptop. Hosting Qwen needs a separately costed, appropriately sized compute service.
- **S3 documents:** not created because document-upload functionality is not implemented yet.
- **TLS/custom domain:** API Gateway has its default HTTPS URL. Add a custom domain and DNS later if desired.
- **Email sender:** verify your domain in Resend before relying on delivery to arbitrary recipients.
- **Stripe live mode:** the current integration and webhook are test mode. Replace with live prices, key and webhook before taking payments.
- **Backup restore:** RDS backups and a restore test still need to be configured and documented.

## Cost and security

RDS, ElastiCache, the internal ALB, Fargate and VPC Link incur ongoing charges; the AWS credits shown in the console are temporary. Review AWS Billing and Cost Explorer and set a budget alert. This deployment is a test environment, not yet launch-ready.

The database master password was shared in chat. Rotate it in RDS when convenient; the API does not use it and will continue using the separate `ayorshiftz_app` database role. Also rotate the Stripe and Resend keys you shared, update Secrets Manager, and roll the ECS service.
