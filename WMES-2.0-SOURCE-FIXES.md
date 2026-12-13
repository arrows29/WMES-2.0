# WMES 2.0 source corrections – 06 Nov 2026

## Included corrections
- Inventory allocation no longer asks operators to type/select opaque excess-stock IDs through browser prompts.
- A shortage now opens a guided allocation dialog that lists only compatible available excess stock.
- The dialog explains source size/side, target shortage size/side, conversion ratio, source quantity, covered quantity and remaining shortage before confirmation.
- Added a read-only API endpoint for eligible excess candidates per shortage.
- Partial excess allocation keeps the shortage open as PENDING so additional compatible stock can be allocated. A fully covered shortage is marked RESOLVED.
- Multi-Article linking no longer filters candidate Articles by Application. Matching Folder Size remains required.
- Falzoni start-form opening checks for an existing production record for the same Article/SF Part/planning date and opens completion for an active record instead of showing a new start form.
- Backend rejects duplicate same-date Article/SF Part production starts even if the shift/key differs.

## Important configuration note
The Size Compatibility Matrix is intentionally not pre-populated. A size/side substitution (for example 06R -> 08L) must be approved and configured by an administrator with the actual conversion ratio. The application must not assume that a smaller size can replace a larger size, or that left/right sides are interchangeable.

## Database safety
This source package excludes `data`, `data-backup`, `target`, and `.git`. Keep the existing database files in your live project. Back up the database before applying source changes.

## Verification
- JavaScript syntax check passed with Node.js.
- ZIP integrity checked.
- Maven build was not run in this environment. Run `mvn clean` and `mvn install -DskipTests` in the Windows project before starting the application.
