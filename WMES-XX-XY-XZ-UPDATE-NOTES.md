# WMES 2.0 – XX / XY / XZ update

## XX – Cutting production records
- Cutting recent-production rows retain explicit View details and Complete actions for in-progress runs, and View details for completed runs.
- Admin Delete is bound through a direct event listener rather than an inline handler.
- Production detail view omits internal production record ID, production key, and shared-session ID; it shows planning date/number where available.

## XY – Quantity and repeated supplementary reconciliation
- Cutting actual quantity inputs have no planned-quantity maximum; actual output may exceed the plan.
- Supplementary Cutting start quantity is taken from the selected shortage's remaining quantity.
- Supplementary Cutting completion displays only that shortage's size/side and remaining required quantity.
- On supplementary completion, the previous shortage cycle is closed; a lower actual creates a new linked shortage cycle, a higher actual creates excess stock, and an exact match closes the shortage without a difference record.
- Automatic sync skips supplementary runs because their reconciliation is recorded at completion.

## XZ – Deleted shortage records reappearing
- Admin shortage deletion now marks the record DELETED instead of physically removing its source marker.
- Deleted records are excluded from the Open Shortages API.
- The synchronization idempotency check still sees the DELETED source record, preventing automatic re-creation from the same completed Cutting run.

## Install
1. Stop WMES with Ctrl+C.
2. Copy the `src` folder from this package into the existing project, replacing matching source files. Copy the update notes if desired.
3. Do not replace `data`, `data-backup`, or your existing database files.
4. From the project directory run `mvn clean`, `mvn install -DskipTests`, then `mvn spring-boot:run`.
5. Hard-refresh the browser with Ctrl+F5.

The package intentionally excludes `data`, `data-backup`, and `target`.
