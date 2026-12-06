# How to run EShop

Run this from the repository root in Windows PowerShell. The customer storefront, seller app, and four backend services each need their own terminal. MongoDB and Redis must already be running.

## What you will have running

| Process | Address | What it is |
| --- | --- | --- |
| Customer storefront (`user-ui`) | http://localhost:3000 | Next.js shop for buyers |
| Seller app (`seller-ui`) | http://localhost:3001 | Next.js shop dashboard |
| API gateway (`api-gateway`) | http://localhost:8000 | Routes browser calls to the services |
| Auth service (`auth-service`) | http://localhost:6001 | Accounts, cart, shops, Stripe |
| Product service (`product-service`) | http://localhost:6002 | Catalog, products, images, discounts |
| Order service (`order-service`) | http://localhost:6004 | Checkout, orders, signed payment webhook |
| MongoDB | `127.0.0.1:27018` | Isolated replica set `eshop-dev` |
| Redis | `127.0.0.1:6379` | Sessions and OTP state |

The browser apps talk to the gateway at http://localhost:8000. Auth Service Swagger is at http://localhost:6001/api-docs, and Product Service Swagger is at http://localhost:6002/api-docs (also proxied through http://localhost:8000/product/api-docs when the gateway is running). Gateway health is http://localhost:8000/gateway-health.

## Prerequisites

- Node.js 20 or newer, and npm
- MongoDB server tools (`mongod` and `mongosh`)
- Redis, or Docker Desktop so Redis can run in a container
- A configured `.env` file in the repository root (see below)

SMTP, Google sign-in, Stripe, and ImageKit are optional for browsing the apps. Registration email, Google login, seller payments, and image upload need those credentials filled in.

## 1. Install dependencies

```powershell
npm ci --legacy-peer-deps
```

If PowerShell blocks local scripts in this session, allow them without changing the machine policy:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

If `npm ci` fails because the lockfile and `package.json` disagree, use `npm install --legacy-peer-deps` instead.

## 2. Configure `.env`

The local Nx and Prisma scripts in `tools/` read the repository root `.env` and refuse to run unless `DATABASE_URL` is exactly the isolated database:

```text
mongodb://127.0.0.1:27018/eshop_development?replicaSet=eshop-dev
```

If `.env` does not exist yet, create it in the repository root using the variable names in [environment configuration](environment-configuration.md). Set `ACCESS_TOKEN_SECRET` and `REFRESH_TOKEN_SECRET` to two different random strings of at least 32 characters. Set `REDIS_DATABASE_URL` to your Redis provider URL, or `redis://127.0.0.1:6379` if using the local container below. Leave provider keys empty until you need those features.

Do not point `DATABASE_URL` at the Windows MongoDB service on port 27017. The scripts will stop if you do.

## 3. Start MongoDB

In its own terminal, from the repository root:

```powershell
New-Item -ItemType Directory -Force tmp/eshop-dev-mongodb/data | Out-Null
mongod --dbpath "$PWD/tmp/eshop-dev-mongodb/data" --bind_ip 127.0.0.1 --port 27018 --replSet eshop-dev
```

If MongoDB exits with `FileRenameFailed` / `Access is denied` while writing diagnostic files, start it again with diagnostics turned off:

```powershell
mongod --dbpath "$PWD/tmp/eshop-dev-mongodb/data" --bind_ip 127.0.0.1 --port 27018 --replSet eshop-dev --setParameter diagnosticDataCollectionEnabled=false
```

Leave that window open. The first time this data directory is used, initialize the replica set in a second window:

```powershell
mongosh "mongodb://127.0.0.1:27018/admin?directConnection=true" --eval "rs.initiate({_id:'eshop-dev',members:[{_id:0,host:'127.0.0.1:27018'}]})"
```

If MongoDB says the replica set is already initialized, that command is not needed. Confirm the node is `PRIMARY`:

```powershell
mongosh "mongodb://127.0.0.1:27018/admin?directConnection=true" --eval "rs.status().members.map(m => ({name:m.name,stateStr:m.stateStr}))"
```

## 4. Start Redis

If `REDIS_DATABASE_URL` in the root `.env` uses a hosted provider, the Auth Service must be able to reach that provider. A local Docker container will not affect the configured hosted connection.

For a local Redis URL, start Docker Desktop and run:

```powershell
docker start eshop-redis 2>$null
if ($LASTEXITCODE -ne 0) { docker run -d --name eshop-redis -p 6379:6379 redis:7-alpine }
```

Login and session flows need Redis. Catalog pages can still load if Redis is down, but sign-in will fail.

You can verify the configured Redis and SMTP connections without sending email:

```powershell
node tools/Check-AuthDependencies.cjs
```

This command authenticates to the providers configured in the root `.env`; its output excludes credentials. If run in a restricted agent environment, it may require network approval.

## Customer sign-in sessions

The login page's **Remember me on this device** option applies to email and Google sign-in. Checked sessions use persistent cookies with a refresh token valid for seven days. Unchecked sessions use browser-session cookies; browsers that restore sessions can retain those cookies. Refreshing access tokens preserves the original preference. Passwords and tokens are never stored in browser local storage by this option. Use **Sign out** when finished on a shared device.

## 5. Generate Prisma Client and sync the schema

```powershell
.\tools\Invoke-LocalPrisma.ps1 validate
.\tools\Invoke-LocalPrisma.ps1 generate
.\tools\Invoke-LocalPrisma.ps1 db push
```

Run these only after MongoDB is `PRIMARY`. `db push` writes to `eshop_development` on port 27018.

## 6. Start the backend

Use a separate terminal for each command. Start these before the frontends:

```powershell
.\tools\Invoke-LocalNx.ps1 serve auth-service
.\tools\Invoke-LocalNx.ps1 serve product-service
.\tools\Invoke-LocalNx.ps1 serve order-service
.\tools\Invoke-LocalNx.ps1 serve api-gateway
```

Wait until the logs show the listeners:

- Auth Service is running at http://localhost:6001/api
- Product service is listening at http://localhost:6002
- Order service is listening at http://localhost:6004
- API gateway is listening at http://localhost:8000

Regenerate the Swagger documents after changing routes:

```powershell
npm.cmd run auth-docs
npm.cmd run product-docs
```

The generated JSON is served by each service at `/docs-json` and the interactive UI is served at `/api-docs`.

## 7. Start the frontend

```powershell
.\tools\Invoke-LocalNx.ps1 dev user-ui '--port=3000'
.\tools\Invoke-LocalNx.ps1 dev seller-ui '--port=3001'
```

Open http://localhost:3000 for the store and http://localhost:3001 for the seller app.

The `tools/Invoke-LocalNx.ps1` wrapper loads allowlisted values from `.env` and forces the isolated database URL. Use it for Nx commands in this repo so the apps do not pick up a different `DATABASE_URL` from the shell.

## Check that it is up

```powershell
Invoke-WebRequest http://localhost:8000/gateway-health -UseBasicParsing
Invoke-WebRequest http://localhost:3000 -UseBasicParsing
Invoke-WebRequest http://localhost:3001 -UseBasicParsing
```

A healthy gateway returns `{"message":"Welcome to api-gateway!"}`.

## Stop

Close each app terminal, or press Ctrl+C in it. Stop Redis with `docker stop eshop-redis`. Stop the isolated MongoDB with Ctrl+C in its window. Leave the Windows MongoDB service on port 27017 alone.

## Ports already in use

If a serve command fails because a port is taken, find the listener and stop that process before starting again:

```powershell
Get-NetTCPConnection -LocalPort 3000,3001,6001,6002,8000 -State Listen |
  Select-Object LocalPort, OwningProcess
```

More setup detail is in [installation](installation.md), [environment configuration](environment-configuration.md), and [local services](local-services.md).
