WMES 2.0 – Combined update based on the latest user-uploaded source

Included changes in this patch:
1. XS: Article linking now uses one dialogue. Article/SF selections, confirmation summary, and Confirm Add are in the same modal; no second popup is created.
2. XP: Planning Article lists are grouped by Article Code + Plan No. + SL No. The Falzoni planning endpoint accepts Plan No. and SL No. filters. Article link candidates are separately grouped by the same planning identity and displayed with Plan/SL labels. Link POST validates the selected planning date, Plan No., and SL No. when supplied. Linked sfKey encodes this planning identity.
3. XA: Folder-size comparison normalizes case, whitespace, multiplication sign/x, and trailing mm. Candidate filtering and backend validation use the normalized value. Application is not part of linking eligibility.
4. XQ: After starting/completing, the currently displayed Falzoni context retains Plan No./SL No. when refreshed; Cutting context is also refreshed after start/completion.
5. XR: Details modal no longer displays internal record ID, production key, or shared session ID; it shows user-facing Article Code, planning date, Plan No., and SL No. where encoded in the production key.

Important limitations / verification:
- This is a source patch based on the uploaded ZIP. The user's existing data and data-backup folders are intentionally excluded.
- The current schema stores planning identity in sfKey; no database schema migration was introduced.
- The uploaded source still contains the existing XX/XY/XZ/XO logic. This patch does not certify those workflows as fully correct; they require operational testing, especially recursive supplementary reconciliation, shortage soft-delete/sync suppression, and shortage-only supplementary Cutting entry.
- Maven was not available in this build environment, so Java compilation was not run. JavaScript syntax was checked with node --check and passed. ZIP integrity was checked.
