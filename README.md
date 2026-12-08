# Swan Valley Group Digital Leave Management System

A role-based leave application and approval system built with Next.js, PostgreSQL, and SMTP notifications.

## What it includes

- Employee accounts, leave applications, supporting documents, and leave-balance visibility.
- HOD recommendations for non-executive employees, followed by HR decisions.
- HR review and Executive Chairperson decisions for executive-management applications.
- HR account onboarding, audited leave-balance updates, application history, and print views.
- Hashed passwords and database-backed sessions; role-checked routes for applications and attachments.
- A persistent email outbox. Notices are attempted when workflow actions are submitted; failures remain visible to HR for follow-up.
- Manual Belina processing records. This application does not connect to Belina or write to its database.

Leave policy and entitlement rules are not inferred by the system. HR enters balances and remains responsible for confirming policy and recording approved leave in Belina.

## Requirements

- Node.js 20.9 or later and npm.
- PostgreSQL 13 or later.
- Optional SMTP credentials for email notifications.

## Local setup

1. Install dependencies:

   ```sh
   npm ci
   ```

2. Copy `.env.example` to `.env.local` and set `DATABASE_URL` to your PostgreSQL database. Set `DATABASE_SSL=true` when your database provider requires TLS with certificate verification.

   PowerShell:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   macOS/Linux:

   ```sh
   cp .env.example .env.local
   ```

3. Apply the schema:

   ```sh
   npm run db:migrate
   ```

4. Set `HR_EMPLOYEE_NO`, `HR_NAME`, `HR_EMAIL`, `HR_PASSWORD`, and `HR_DEPARTMENT` in `.env.local`. Use a unique employee number and a strong password of at least 12 characters. Create the first HR account:

   ```sh
   npm run db:create-hr
   ```

5. Start the application:

   ```sh
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

Keep `.env.local` private; `.env*` files are ignored by Git. Never use example credentials in production.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string used by the app and migration scripts. |
| `DATABASE_SSL` | No | Set to `true` to require verified TLS for PostgreSQL. |
| `SMTP_HOST` | For email | SMTP server hostname. |
| `SMTP_PORT` | For email | SMTP port; defaults to `587`. |
| `SMTP_SECURE` | For email | Set to `true` when SMTP uses implicit TLS, commonly port `465`. |
| `SMTP_USER` / `SMTP_PASSWORD` | If SMTP requires authentication | SMTP login credentials. |
| `SMTP_FROM` | For email | Sender address displayed on notices. |
| `HR_EMPLOYEE_NO`, `HR_NAME`, `HR_EMAIL`, `HR_PASSWORD`, `HR_DEPARTMENT` | Only for first HR setup | Initial HR account values used by `npm run db:create-hr`. |

If SMTP is not configured, notices remain in the database outbox. Email delivery currently runs during workflow actions rather than through a scheduled background worker; configure monitoring and a worker before relying on automatic retries at scale.

## Checks

```sh
npm test
npm run lint
npm run build
```

The test suite covers workflow state transitions. A live PostgreSQL service and SMTP credentials are required to test the complete database and email flows.

## Deployment

For Vercel, connect the GitHub repository and add `DATABASE_URL`, `DATABASE_SSL`, and any SMTP variables to the project’s environment-variable settings. Use a managed PostgreSQL database reachable from the deployment. Run `npm run db:migrate` against that database before serving the app, and provision the initial HR account with `npm run db:create-hr` using private environment values. Do not add production credentials to Git or the repository’s `.env.example`.

The current application needs a production PostgreSQL database; a successful static build by itself does not make the database-backed workflows operational.

## Belina integration status

Belina processing is manual: HR records the external reference after entering an approved leave in Belina. A real integration requires the vendor-supported API/version and authentication contract, vendor authorization, and HR-confirmed leave categories and entitlement rules. Do not connect directly to Belina’s database or invent an API endpoint.
