WMES 2.0 - Plan Number Initialization Fix

This patch fixes the JavaScript error: Cannot access 'planNo' before initialization.
It also restores the planning-sheet Article Code display, e.g. P1_W13733L-PLM05R,
and shows the SL number separately.

Install: copy src/main/resources/static/app.js into the same path in your existing
WMES project, replacing that file. Do not replace data or data-backup.
Then restart Spring Boot and hard-refresh Chrome (Ctrl+F5).
