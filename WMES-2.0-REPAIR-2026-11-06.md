# WMES 2.0 repair update — 6 November 2026

## Fixes in this package

1. **Completed Falzoni and Cutting details**
   - Added `GET /api/sf/runs/{id}` so a details modal retrieves the selected record directly instead of searching only the latest-200 list response.
   - Updated the details modal to use that endpoint.
   - Retained row-click and explicit View details actions in both recent-production tables.
   - Removed the legacy Application field from the production details display.

2. **Shortage allocation diagnostics**
   - The eligible-excess endpoint now returns both allocatable stock and available stock excluded because no approved size/side compatibility rule exists.
   - The allocation dialog shows excluded stock and the exact missing compatibility rule instead of only showing an unhelpful empty state.
   - Size/side matching now normalizes spaces and case consistently in both eligibility checks and allocation validation.

3. **Application removed from active workflow**
   - Removed Application from the Falzoni start form payload and the production start request DTO.
   - Removed Application from the planning Falzoni response and linked production copy logic.
   - Master Data form/controller already use Article, Cutting Parts, SF Parts, Folder Size and size-wise lengths only; no Application field is included.
   - Link Article eligibility remains based on Folder Size only.

4. **Static asset cache busting**
   - Updated the stylesheet and app script URLs in `index.html` with a new version query so browsers do not keep showing an old cached Link Article message or old Application request.

## Files changed

- `src/main/java/in/wmes/api/SfProductionController.java`
- `src/main/java/in/wmes/api/ShortageExcessController.java`
- `src/main/java/in/wmes/api/LinkedProductionController.java`
- `src/main/java/in/wmes/api/PlanningController.java`
- `src/main/resources/static/app.js`
- `src/main/resources/static/index.html`

## Important

This is a source update. JavaScript syntax and ZIP integrity are checked. Maven compilation was not run in this environment. Keep the existing `data` and `data-backup` folders; this package intentionally excludes database files.
