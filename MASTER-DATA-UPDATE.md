# WMES 2.0 – Manual Master Data

## What changed
- Removed the Master Data Excel import screen and import API.
- Added manual create, view, edit and delete for Article + Cutting Parts mappings.
- Fields: ARTICLE, CUTTING PARTS, SF PART 1–7 and FINAL SF PARTS.
- FINAL SF PARTS is a single-select dropdown populated only from the non-empty SF PART values in the same record.
- Server validates that the selected Final SF Part is one of the seven values entered for that record.
- Master-data write operations are restricted to administrators.
- Existing master_data_rows storage is reused; no database reset or schema replacement is required.
- Existing planning and production records are not deleted when a master-data row is edited or deleted.

## Apply the update
1. Stop WMES with Ctrl+C.
2. Back up the `data` folder.
3. Extract this ZIP into your existing WMES project folder, allowing files to be replaced.
4. Do not replace or delete the `data` or `data-backup` folders.
5. Start WMES with `mvn spring-boot:run`.
6. In Chrome, press Ctrl+F5 and open Master Data.

Only the application source files are included in this update; the database folder is not included.

## Article-wise unique SF Part consolidation

The FALZONY screen now calls `GET /api/master-data/articles/unique-sf-parts`.
The endpoint consolidates SF PART 1 through SF PART 7 across all Master Data
records for each Article. Duplicate values are removed case-insensitively after
trimming whitespace, while preserving the first-entered display value and order.
The same SF Part can still appear under a different Article. Each Cutting Parts
record is also returned separately with its own SF Part list; Master Data rows
are not changed by this read operation.
