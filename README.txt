WMES 2.0 - Linked Shortage Article + SL Display Patch

Purpose:
Display the originating shortage's original Article code together with its source SL No. in the linked child row under Falzoni Production Progress.

Changed file (one file only):
src/main/resources/static/app.js

Behaviour:
- Keeps the original Article code as the linked shortage identity.
- Extracts the source SL No. from the linked supplementary SF key (SL-<value>).
- Displays Article code · SL No. in the Article column.
- Labels linked child rows as LINKED SHORTAGE; ordinary linked Article rows remain LINKED ARTICLE.
- Does not change database records, production quantities, allocation rules, or Cutting workflow.

Apply:
Replace only:
src/main/resources/static/app.js

Then restart/rebuild the application as appropriate and hard-refresh the browser (Ctrl+F5).

Validation performed: JavaScript syntax check (node --check) and ZIP integrity check.
Not performed: Maven compilation or live application/database testing.
