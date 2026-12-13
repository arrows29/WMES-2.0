# WMES 2.0 – XXA to XXF update

This source package was prepared from the latest project ZIP uploaded in this conversation.

## Implemented source changes

- XXA: Supplementary Falzoni planned length is calculated from the specific shortage size/side quantity multiplied by the configured size/side length for the relevant Cutting Part. Supplementary Cutting uses the remaining shortage quantity and the completion entry shows only that shortage size/side.
- XXB: Supplementary Cutting start summary and size-wise completion entry use the shortage-specific quantity.
- XXC: Backend supplementary Cutting start validation requires the parent shortage to be in AWAITING_CUTTING and every SF Part mapped to that Cutting Part to have a COMPLETED supplementary Falzoni run carrying that shortage ID.
- XXD: Backend rejects a second supplementary start for the same shortage + Article + production component, regardless of shift. The frontend opens the existing production record when the API returns its ID.
- XXE: The existing View Details button and row click continue to use the same openProductionDetails(id) function and GET /api/sf/runs/{id} endpoint.
- XXF: Cutting planning is now filtered by planning date, Plan No. and SL No. in the API and UI. The planning header shows the selected identity and a size grid. Production keys include Plan No. and SL No. to distinguish same-Article planning entries.

## Important notes

- No database files are included. Existing `data` and `data-backup` must remain untouched.
- Existing historical Cutting records whose keys do not contain PLAN- and SL- cannot always be assigned unambiguously where the same Article had multiple plans on one date. New records will carry the full identity.
- Falzoni supplementary start is blocked with a clear message if the corresponding Master Data size/side length is missing or zero. The system does not guess a conversion.
- Shortage cycles use the existing ShortageRecord and ExcessStock model and existing reconciliation flow. This patch does not add a schema migration.
- Maven is not available in the authoring environment. Java compilation and end-to-end database testing must be completed locally before production use.

## Installation

Stop the application. Extract this package and copy the `src` folder into the existing project, preserving the existing database directories. Then run:

```powershell
mvn clean
mvn install -DskipTests
mvn spring-boot:run
```

Refresh the browser with Ctrl+F5.
