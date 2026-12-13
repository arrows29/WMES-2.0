# WMES 2.0 – A1 to A8 implementation notes

This update is based on the latest user-provided working project and includes the production API controller restored by the previously supplied production API 404 patch.

## Included changes
- A1: Falzoni SF run matching now uses the exact Article Code and exact planning date + Plan Number + SL Number key. Cutting's backend Falzoni-completion gate also checks Plan Number and SL Number so another planning entry cannot unlock it.
- A2/A4: Falzoni and Cutting article cards display the Article Code without the leading P1_/P2_ prefix, append the SL number, and omit planning row counts. Existing size grid remains.
- A3/A4: Falzoni and Cutting history tables show Planning Date, Article + SL, component, machine, operator, shift, completion timestamp, shortage flag and actions.
- A5: Planning-card shortage visibility continues to be driven by unresolved shortage records; resolved/deleted/zero-remaining shortage records are excluded by the existing planning logic.
- A6: Production deletion uses a custom confirmation modal with production details and an explicit Confirm Delete action.
- A7: Falzoni completion form shows the arithmetic sum of planned lengths for records sharing the same sharedSessionId only.
- A8: Falzoni history groups records only by sharedSessionId. The original/earliest record remains visible as parent; an arrow expands/collapses linked child rows in the same table.

## Important notes
- No database files are included. Existing data and data-backup folders must be preserved.
- The backend completion endpoint already completes only records sharing the selected run's sharedSessionId; this behaviour is retained for explicitly linked Articles.
- Java compilation and live database testing must be run on the user's Windows machine. This environment does not have Maven installed.
