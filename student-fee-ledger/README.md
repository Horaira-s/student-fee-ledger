# Student Fee & Due Ledger

A full-stack implementation of the Onnorokom Projukti Limited Software Engineer take-home assignment. Backend: ASP.NET Core 8, PostgreSQL and Redis. Frontend: React 18 + TypeScript.

## Requirements
- .NET 8 SDK (for local backend development)
- Node.js 20+ and npm
- Docker Desktop (recommended for PostgreSQL and Redis)

## Run with VS Code (recommended)
1. Extract this repository and open the `student-fee-ledger` folder in VS Code.
2. Start infrastructure: `docker compose up -d postgres redis`
3. Open terminal 1: `cd backend` then `dotnet restore` then `dotnet run`. API listens on `http://localhost:8081`. The database schema is created on first start.
4. Open terminal 2: `cd frontend` then `npm install` then copy `.env.example` to `.env` and run `npm run dev`. Open the URL printed by Vite (normally http://172.22.64.1:5175/.

## Run all services with Docker
`docker compose up --build` starts PostgreSQL, Redis and backend. Run the React frontend separately using the steps above.

## Environment variables
Backend: `POSTGRES_CONNECTION`, `REDIS_CONNECTION`, `FRONTEND_ORIGIN`. Frontend: `VITE_API_URL`. Defaults are provided for local development. Never commit real production credentials.

## Main API
- `POST/GET /branches`
- `POST/GET /programs`
- `PATCH /courses/{courseId}`
- `POST/GET /students` (`GET` accepts `?search=`)
- `GET /students/{studentId}`
- `POST /students/{studentId}/payments`
- `POST /payments/{paymentId}/reversal`
- `GET /branches/{branchId}/collections?date=YYYY-MM-DD`
- `GET /health`

## Important implementation notes
- All monetary amounts are integer BDT. Discount is validated to two decimal places and the overall discount is rounded using midpoint-away-from-zero (half rounds up). Student course fee snapshots are saved at admission, so later course fee edits do not change existing accounts.
- A branch receives a unique two-digit code. Each 10-digit receipt is that code plus an eight-digit branch sequence. The sequence increment and payment insert share one database transaction, so a failed payment does not consume a receipt number.
- Payment and reversal operations lock the student row with PostgreSQL `FOR UPDATE` before recalculating due or changing reversal state. This serializes simultaneous account mutations across app instances; the UI also blocks rapid duplicate submissions.
- Payments cannot be edited or deleted. Reversals retain the original payment and receipt number, can happen only once, and appear in reports on the reversal date under the original payment branch.
- Payment timestamps and collection date boundaries use `Asia/Dhaka` (UTC+6), regardless of server or cashier timezone. Future payment timestamps are rejected.
- Redis caches the branch list briefly; program data is currently read from PostgreSQL.

## Manual test checklist
1. Create two branches, a program and courses from Setup.
2. Admit a student with multiple courses and a discount.
3. Record partial payments; confirm the due decreases and a 10-digit receipt is issued.
4. Attempt to pay more than due; expect HTTP 422.
5. Reverse a payment with a reason; verify the due increases and the payment remains visible. Try reversing again; expect conflict.
6. Generate a branch collection report for the payment date and reversal date.
7. Change a course fee and verify the existing student snapshot does not change.

## Build checks
Backend: `dotnet build backend/StudentLedger.Api.csproj`
Frontend: `cd frontend && npm install && npm run build`

## Important production hardening
Before production, add authentication/authorization, migrations, structured audit logging, rate limiting, observability, retry policy, backup/restore procedures, and integration/load tests. This assignment UI intentionally has no login, as requested.
