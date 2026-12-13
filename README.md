# WMES 2.0 — Development build 0.2

## Included in this increment
- Java 21 / Spring Boot 3.4.5 Maven application
- Username + password login using Spring Security, Thymeleaf CSRF protection and BCrypt password hashes
- Bootstrap administrator created from environment variables on an empty database
- Responsive WMES 2.0 dashboard
- FALZONY start-production and complete-production API and first working UI
- In-progress/recent SF run list
- H2 file database for local evaluation; MySQL profile for factory deployment
- Factory LAN binding (`0.0.0.0`)

## Requirements
- JDK 21
- Maven 3.9+
- For factory deployment: MySQL 8 and a desktop PC with a reserved/static LAN IP

## Run for local evaluation (Windows PowerShell)
Set a bootstrap admin before first run:
```powershell
$env:WMES_BOOTSTRAP_USERNAME="wmesadmin"
$env:WMES_BOOTSTRAP_PASSWORD="Set-A-Strong-Unique-Password"
mvn spring-boot:run
```
Open http://localhost:8080 and sign in using those credentials.
The H2 database is stored under `./data`. Keep the bootstrap password private. If no credentials are set, no account is created and login is not possible until bootstrap configuration is provided.

## Use MySQL profile
Create a database and restricted database user, then set:
```powershell
$env:SPRING_PROFILES_ACTIVE="mysql"
$env:WMES_DB_URL="jdbc:mysql://localhost:3306/wmes2?createDatabaseIfNotExist=true&useSSL=false&serverTimezone=Asia/Kolkata"
$env:WMES_DB_USER="wmes_app"
$env:WMES_DB_PASSWORD="YOUR_DATABASE_PASSWORD"
$env:WMES_BOOTSTRAP_USERNAME="wmesadmin"
$env:WMES_BOOTSTRAP_PASSWORD="A-STRONG-UNIQUE-PASSWORD"
mvn spring-boot:run
```
After the first administrator is created, remove/clear bootstrap credentials from the environment. Use HTTPS termination, firewall rules, regular tested backups, and restricted DB credentials before factory production use.

## API endpoints (authenticated except health/login)
- `GET /api/health`
- `GET /api/me`
- `GET /api/sf/runs`
- `POST /api/sf/runs/start`
- `POST /api/sf/runs/{id}/complete`

### Start request example
```json
{
  "sfKey":"2026-11-02_P1_W74515L-BLS_BACK LIN FIRST",
  "articleCode":"W74515L-BLS",
  "componentName":"BACK LIN FIRST",
  "machine":"FALZONY 1",
  "operatorName":"Operator name",
  "secondOperator":"",
  "shift":"P1",
  "startAt":"2026-11-02T19:30:00"
}
```
Completion requires `endAt` and non-negative integer `quantity`; `totalLength` and `remarks` are optional.

## Current limitations / safety notes
This is a development build, not approved for live production. Existing AppSheet records are NOT yet migrated. Article/plan dropdowns, source-specific validations, linked production rows, shift rules, idle time deduction, quantity/length calculations, damage/shortage/excess and incentive formulas are not yet implemented. The current SF start form requires a unique SF key to prevent duplicate starts. We must reconcile the full AppSheet actions and expressions before using it operationally. Role authorization beyond authenticated access is also a next-stage item.

## FALZONI Machine Idle module (implemented)

- Both authenticated operators and supervisors can create and close idle records.
- Create an idle entry with machine, operator, shift date, shift, start date/time, reason and optional reason details.
- Only one OPEN idle record is allowed per machine at a time.
- Close an entry with end date/time and optional mechanic, observation and corrective-maintenance details.
- Idle duration is calculated by the server in minutes; overnight and shift-boundary intervals are supported.
- Open and closed records are available through the Machine Idle screen with status and text filters.
- API: `GET /api/falzoni/idle`, `GET /api/falzoni/idle/summary`, `POST /api/falzoni/idle/start`, `POST /api/falzoni/idle/{id}/close`.

Machine and operator fields are text inputs in this first iteration because their authoritative master lists have not yet been migrated. They can be changed to master-data dropdowns when those lists are imported. Idle reason choices are currently a starter list and should be reconciled with the full factory reason master before live deployment.

## Admin Console and shift configuration

Sign in with the bootstrap administrator account configured through `WMES_BOOTSTRAP_USERNAME` and `WMES_BOOTSTRAP_PASSWORD`. Open **Admin Console** to:

- Add and enable/disable factory machines.
- Add operator, supervisor and administrator accounts. Passwords are stored using BCrypt hashes.
- Configure shift names, start times and end times. Overnight shifts (for example 22:00–06:00) are supported.

Machine Idle's **New Idle Entry** dialog now loads active machines and active non-admin users from these master lists. It detects the shift from the server's local clock and the configured shift timings, and fills the shift name and operational shift date automatically. If no shift matches the current time, or no active machines/operators are configured, saving is disabled until the administrator completes the setup.

Admin Console write operations are restricted to accounts whose role is `ADMIN`. The shift auto-detection endpoint is available to authenticated users so the Machine Idle form can populate its dropdowns.

Configure all active shift windows so they do not overlap. The app uses the server PC's local date/time for shift detection; ensure the server PC clock and time zone are correct.


## Master Data import (build 0.3)

Open **Master Data** and import the `.xlsx` key-generation workbook. WMES reads these exact workbook tabs:
- `ARTICLE + CUT PARTS`
- `Cutting Length`
- `FOLDER SIZE`

The importer stores non-empty data rows and their column headings in the WMES database. Re-importing replaces only the matching three master-data categories; it does not delete users, machines, shifts, idle records or production records. Only ADMIN users can import. The page displays the imported records (up to 500 visible rows per tab; all rows remain stored). Formula cells are read using their cached Excel results where available. For the best result, upload an `.xlsx` file saved by Excel/Google Sheets with calculated values present.

The Planning Upload page is currently a workflow placeholder. The full planning conversion/key-generation and FALZONY start/complete integration is not yet enabled in this increment. This is deliberate: the workbook contains Google Sheets-specific formulas and dependent conversion tabs, and the key-generation rules must be ported and validated against a known expected output before this is used for production.

## Daily Planning Upload and Article navigation (build 0.4)

- Open **Planning Upload** and upload an `.xlsx` file using the first worksheet.
- Required header columns (header matching ignores spaces, dots and colons): `DATE`, `PLAN NO`, `SL NO`, `MAT.NO`.
- Optional columns: `SIZE`, `CTGY`, `PC`, `GRID SIZES`, `GRID`.
- `MAT.NO` is expected to end in a two-digit size and an `L` or `R` side marker, for example `FIU-W13733L-BRN05L`. WMES removes the `FIU-` prefix and extracts Article `W13733L-BRN`, size `05`, and Article Code `P1_W13733L-BRN` for Plan `P1`.
- WMES calculates `GRID SIZES` from the distinct sizes in the same date + plan + SL No + Article group, and `GRID` from the smallest and largest size (for example `05X09`).
- Uploads are appended as planning history; they do not overwrite Master Data or previous planning uploads. Invalid rows are skipped and reported.
- FALZONY and Cut Parts Cutting now provide date → Article navigation. FALZONY displays the Article's unique SF Parts, removing repeated values only within that Article, while retaining each Cutting Part's individual mapping. Cutting displays the Article's associated Cutting Parts.
- The `ARTICLE` value maintained in Master Data must match the Article extracted from MAT.NO (without the size and L/R suffix).
- Planning upload is available to ADMIN and SUPERVISOR roles.
