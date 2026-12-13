# WMES 2.0 – A14 and A18 implementation update

Baseline: user-uploaded `WMES-2.0-development (5)(2).zip`.

## A14 – Production History alignment restoration
- Retained the existing production-history table and interaction model; no redesign.
- Restored consistent row height and cell spacing for Falzoni and Cutting history.
- Aligned table headings and row data, retaining the Article cell's left alignment and centered operational columns.
- Retained the Article/expand control, action buttons, fixed column geometry, and vertical separators.
- Applied the same linked-session parent/child expand behaviour to Cutting history as Falzoni history.
- Existing A10–A13 functionality remains in place.

## A18 – Falzoni-only shared shortage session
- Added `GET /api/sf/eligible-shortages` to return unresolved shortages with their original Planning Date, Article, Plan No., SL No., Cutting Part, size/side, remaining quantity, associated SF Parts, and calculated supplementary length.
- Added the A18 choice dialog before normal Falzoni production start when eligible shortages exist.
- YES starts the selected Falzoni operation and creates all selected shortage Article/SF Part runs in the same shared session. Each linked run retains the shortage's original planning identity in its production key and carries its supplementary planned length.
- Shortages are moved into supplementary Falzoni status only within the same transactional start request. Invalid or stale selections roll back the start.
- Shared-session completion updates all linked production records and checks each shortage independently before moving it to Awaiting Cutting.
- NO starts the selected operation independently and does not change shortage records.
- The dialogue is called only from the Falzoni start flow. Cutting has no A18 prompt and its start workflow is unchanged.

## Existing data and deployment
- The `data` and `data-backup` directories are retained from the uploaded project and are not modified by this source update.
- Back up the project and database before deployment. Test against a copy of the live database first.
- JavaScript syntax validation passed with `node --check`.
- Maven is not installed in the build environment, so a Maven/Java compilation could not be run here. Run `mvn clean package -DskipTests` on the deployment machine before replacing the running application.
