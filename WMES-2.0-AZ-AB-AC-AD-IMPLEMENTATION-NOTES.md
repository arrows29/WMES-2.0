# WMES 2.0 – AZ + AB + AC + AD implementation notes

This package is based on the AB source package and retains the existing application files and database folders are excluded from the ZIP.

## Included

### AB – Machine idle production restriction
- Backend blocks Falzoni/Cutting start when the selected machine has an OPEN Machine Idle or Breakdown record.

### AZ – Falzoni to Cutting readiness
- Cutting Part cards remain visible and show pending associated SF Parts.
- Cutting cards are disabled until every mapped SF Part has a COMPLETED Falzoni run for the selected planning date and Article.
- Cutting start endpoint independently rechecks the same condition and returns HTTP 409 if any SF Part is pending.

### AC – Shortage and excess foundation
- Persistent tables for excess stock, shortage records and size compatibility rules.
- API to record size/side planned-vs-actual cutting differences.
- Admin-only compatibility rule creation with a conversion ratio.
- Manual excess allocation API validates source stock balance, compatibility matrix, ratio and remaining shortage before reserving stock.
- Supplementary Falzoni status and supplementary cutting status endpoints are present.
- Inventory screen lists excess, shortages and compatibility rules and supports recording differences and manual allocation.

### AD – Multi-Article linking foundation
- Master Data now stores an optional Application value.
- Falzoni production records store Application, Folder Size and a shared session ID.
- Link Article button is shown for in-progress Falzoni SF operations.
- Link dialog filters candidate Articles by planning date, Application and exact Folder Size; user selects the SF Part and confirms.
- Linked production inherits the original session's start date/time, machine, operator, second operator and shift.
- Completing one linked run completes the shared session's records.

## Important implementation limitations / setup

1. Existing Master Data records have no Application value. Admin must edit relevant Master Data rows and populate Application consistently before AD can find eligible linked Articles.
2. Folder Size must be configured for the relevant SF Part using Folder In and Folder Out values. Exact combined text is used for matching.
3. AC now captures size-wise planned-vs-actual differences automatically when a Cutting production run is completed. It derives planned quantities from the planning rows for the run's planning date and Article, reads actual quantities from the completion size breakdown, and creates persistent excess/shortage records. The Inventory Management screen reads those records from the shortage/excess APIs. The manual difference-entry form remains available for corrections or legacy records.
4. AC supplementary Falzoni status transitions are currently exposed as workflow APIs; automatic creation of linked supplementary SF production runs and automatic calculation/distribution of supplementary SF length by Cutting Part are not yet fully integrated.
5. Carry-forward prompting and automatic inclusion of an uninitiated shortage in the next same-Article Falzoni production run, including SF-Part-specific length redistribution, are not yet implemented in this patch. This remains a required AC follow-up and must not be treated as complete.
6. AD shared completion currently uses the selected run's submitted total length for that run and each linked run's own planned length for its record. A dedicated combined actual-length allocation screen is not implemented; verify output allocation policy before using linked sessions for production accounting.
7. AZ currently checks mapped SF Part completion against the selected planning date and Article. It uses the active application's current planning/master associations; master-data changes do not rewrite stored historical run data.
8. The ZIP excludes `data`, `data-backup`, and `target`. Do not delete or replace those folders during installation.

## Validation performed
- JavaScript syntax check with Node.js passed.
- ZIP integrity check passed.
- Maven compile and live database tests were not run in this environment because Maven is not installed and network access to download it was unavailable.


## Follow-up correction – Link Article, AC reconciliation and admin deletion
- Falzoni production history table now also exposes Link Article for IN_PROGRESS records; the SF Part card keeps the same action beside Complete.
- Link Article backend attempts to recover missing Application and Folder Size from the Article/SF Part Master Data mapping before rejecting the link. The master mapping must still contain valid Application and Folder In/Out values.
- Inventory Management now runs an authenticated reconciliation against completed Cutting production records before loading the excess/shortage lists. This recovers size-wise differences for completed records whose automatic recording was missed, without duplicating records already sourced from that run.
- Excess records now retain a source production-run key for idempotent reconciliation.
- Administrators can delete an individual production entry from the Falzoni or Cutting production history. The backend enforces ROLE_ADMIN. Deleting a production entry deliberately does not delete shortage/excess inventory records.
- Validation performed for this package: Node.js syntax check passed; ZIP integrity passed. Maven compilation and database migration were not run in this environment.
