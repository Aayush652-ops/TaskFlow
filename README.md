# TaskFlow

A personal task and productivity management application.

## Tech Stack

- React
- Node.js
- Express.js
- PostgreSQL

## Project Status

Currently under development.

## Backend Setup

1. Create a PostgreSQL database.
2. Create `backend/.env` (never commit it):

   ```env
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=taskflow
   DB_USER=postgres
   DB_PASSWORD=your-database-password
   JWT_SECRET=a-long-random-string
   ```

   `JWT_SECRET` signs login tokens and must be at least 32 characters. Generate one with:

   ```sh
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

3. Install, create the tables and start the server:

   ```sh
   cd backend
   npm install
   npm run migrate
   npm start
   ```

The API runs on `http://localhost:5000`.

### Tasks created before authentication

`npm run migrate` keeps existing tasks, but they have no owner, so nobody can see them.
To give them to an account, register it first, run this SQL, then run `npm run migrate`
again to make the owner column required:

```sql
UPDATE tasks
SET user_id = (SELECT id FROM users WHERE email = 'you@example.com')
WHERE user_id IS NULL;
```

## Authentication

Register, log in, then send the token with every task and dashboard request:

```
Authorization: Bearer <token>
```

Tokens expire after 1 hour; log in again to get a new one. Each user can see and change
only their own tasks. Asking for another user's task returns `404`.

| Method | Path                        | Token required |
| ------ | --------------------------- | -------------- |
| GET    | `/api/health`               | No             |
| POST   | `/api/auth/register`        | No             |
| POST   | `/api/auth/login`           | No             |
| GET    | `/api/tasks`                | Yes            |
| POST   | `/api/tasks`                | Yes            |
| PATCH  | `/api/tasks/:id`            | Yes            |
| DELETE | `/api/tasks/:id`            | Yes            |
| GET    | `/api/dashboard/statistics` | Yes            |

## Example Requests

These use curl in a Bash shell (macOS, Linux or Git Bash).

```sh
# Register: the password is at least 8 characters and at most 72 bytes
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Sam","email":"sam@example.com","password":"correct horse"}'

# Log in
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"sam@example.com","password":"correct horse"}'

TOKEN="paste-the-token-here"

# Create a task
curl -X POST http://localhost:5000/api/tasks \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Plan project","priority":"High","due_date":"2027-01-15"}'

# List, search, filter, sort and paginate
curl "http://localhost:5000/api/tasks?search=project&status=Todo&priority=High&sortBy=due_date&order=asc&page=1&limit=10" \
  -H "Authorization: Bearer $TOKEN"

# Update and delete
curl -X PATCH http://localhost:5000/api/tasks/1 \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"Completed"}'

curl -X DELETE http://localhost:5000/api/tasks/1 -H "Authorization: Bearer $TOKEN"

# Dashboard statistics
curl http://localhost:5000/api/dashboard/statistics -H "Authorization: Bearer $TOKEN"
```

In PowerShell:

```powershell
$body = @{ email = 'sam@example.com'; password = 'correct horse' } | ConvertTo-Json
$login = Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/auth/login -ContentType 'application/json' -Body $body
$headers = @{ Authorization = "Bearer $($login.token)" }

Invoke-RestMethod -Uri http://localhost:5000/api/tasks -Headers $headers
```

A successful login returns:

```json
{
  "success": true,
  "token": "<jwt>",
  "user": { "id": 1, "name": "Sam", "email": "sam@example.com" }
}
```

Errors share one shape, `{ "success": false, "message": "..." }`:

| Status | Meaning                                              |
| ------ | ---------------------------------------------------- |
| 400    | Invalid input                                        |
| 401    | Missing, invalid or expired token, or a failed login |
| 404    | Task or route not found                              |
| 409    | Email already registered                             |
| 413    | Request body too large                               |
| 500    | Server error                                         |

## Running Tests

```sh
cd backend
npm test
```

The tests send real HTTP requests to the app, using Node's built-in test runner. They need
PostgreSQL running and the `DB_*` values in `backend/.env`; `JWT_SECRET` is not needed.

Each test file creates a temporary schema named `taskflow_test_*`, works only inside it and
drops it afterwards, so your own tables are not touched. The database user therefore needs
permission to create schemas. To use a separate database, create it and set `TEST_DB_NAME`.
Do not run the tests against a production database.
