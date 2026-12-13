# WMES 2.0 – UI workflow update

This source update builds on the previous size-wise FALZONI update.

Included:
- Renamed the navigation labels to "Falzoni Section" and "Cutting Section".
- Added a date -> Article -> Cutting Part card flow for Cutting Section.
- Added Cutting production start using the configured active shift, machine, and Cutting-assigned operators.
- New production starts open the completion-entry panel immediately.
- Cutting production records store the planned quantity derived from the PC values in the selected planning rows; completion captures a quantity.
- Admin Console user creation now requires an assigned section when role is Operator (Falzoni or Cutting).
- Operator dropdowns are filtered by assigned section.
- Falzoni production list excludes Cutting records.

Important limitations:
- Cutting completion currently captures one editable total quantity. The detailed per-size editable completion grid has not yet been implemented.
- No Maven build was run in this environment. Verify with `mvn clean install -DskipTests` in the user's Java/Maven environment.
- Existing database folders are intentionally excluded from this source ZIP. Keep the existing `data` and `data-backup` folders when applying it.
