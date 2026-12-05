# Environment configuration

Use the root `.env` for local values. Start Nx or Prisma through the scripts in tools/: they read `.env`, validate the database URL, load an allowlist of keys into the child process, and ensure the validated local database URL takes precedence.

The current working tree does not include an `.env.example`; use the variable list below when creating the private root `.env`. Never paste real credentials into documentation.

| Variable | Purpose |
| --- | --- |
| DATABASE_URL | MongoDB URL; guarded commands require 127.0.0.1:27018/eshop_development?replicaSet=eshop-dev |
| REDIS_DATABASE_URL | Redis connection used by OTP/session state |
| ACCESS_TOKEN_SECRET | Signs access tokens; use a random local-only value |
| REFRESH_TOKEN_SECRET | Signs refresh tokens; use a distinct random local-only value |
| USER_UI_ORIGIN, SELLER_UI_ORIGIN | Allowed storefront origins for credentialed CORS and origin checks |
| NEXT_PUBLIC_API_GATEWAY_URL | Browser-side API base URL used by both frontends |
| API_GATEWAY_URL | Server-side API base URL used by the customer storefront |
| NEXT_PUBLIC_USER_UI_URL, NEXT_PUBLIC_SELLER_UI_URL | Cross-app links between customer and seller interfaces |
| NEXT_PUBLIC_GOOGLE_CLIENT_ID, GOOGLE_CLIENT_ID | Same Google Identity Services Web client ID for browser button rendering and server-side token verification |
| AUTH_SERVICE_URL, PRODUCT_SERVICE_URL | Gateway upstream service addresses |
| ORDER_SERVICE_URL, ORDER_SERVICE_PORT | Order Service upstream URL and listener port (default 6004) |
| ORDER_STRIPE_WEBHOOK_SECRET | Signing secret for Order Service's direct Stripe webhook; distinct from the Connect webhook secret |
| PLATFORM_FEE_BPS | Platform fee in basis points (0 to 9999); defaults to 0 |
| SMTP_HOST, SMTP_PORT, SMTP_SERVICE, SMTP_USER, SMTP_PASS | Mail provider connection and credentials |
| IMAGEKIT_PRIVATE_KEY | Server-side ImageKit credential for product image operations |
| STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET | Stripe test-mode API and seller Connect webhook verification credentials |
| STRIPE_REFRESH_URL, STRIPE_RETURN_URL | Seller Connect onboarding return destinations |
| KAFKA_BROKER, KAFKA_USERNAME, KAFKA_PASSWORD | SASL/SCRAM connection for the user-activity Kafka producer and consumer |
| KAFKA_CA_PATH | Optional path to the Kafka CA certificate; defaults to `./certs/ca.pem` |
| KAFKA_CLIENT_ID, KAFKA_USER_EVENTS_TOPIC, KAFKA_USER_EVENTS_GROUP | Optional Kafka client/topic/group overrides; the topic defaults to `users_events` |
| KAFKA_CONSUMER_DISABLED | Set to `true` when the analytics worker should not connect to Kafka |

Seller onboarding creates a Stripe Express connected account and an account onboarding link. The platform owner must first complete [Connect registration](https://dashboard.stripe.com/connect/registration); a secret API key alone does not activate Connect. The seller then completes Stripe's hosted onboarding, and the payments page checks the account's payout status. This flow creates a connected account for the seller; it does not sign an existing independent Stripe account into EShop.

Default local application ports are listed in the [system overview](../architecture/system-overview.md). Services also honor a process-level PORT; the guarded wrapper does not read arbitrary variables from `.env`.

The Kafka worker consumes `users_events` and flushes user/product analytics in batches every three seconds. Start it with `npx nx serve kafka-service` after the Kafka variables and CA certificate are configured. Storefront activity is posted to `POST /api/user-events`; the API derives the authenticated user from the verified session rather than trusting a browser-supplied user ID.

To enable Google sign-in, follow Google's [Web client setup guide](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid), create an OAuth client with application type **Web application**, and add `http://localhost` and `http://localhost:3000` as authorized JavaScript origins. Set the resulting client ID in both Google ID variables above and keep the browser and server values identical. The client ID is public configuration; do not put a client secret in the storefront or repository. Without a client ID, the login and registration pages show a disabled Google button with setup guidance.

The repository root `.env` is the only environment file used by this workspace. Keep it private and never commit newly added credentials. See [authentication and security](../architecture/authentication-and-security.md).
