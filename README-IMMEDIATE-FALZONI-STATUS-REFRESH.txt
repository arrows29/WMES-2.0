WMES 2.0 - Immediate Falzoni/Cutting Status Refresh Fix

Replace this file in your existing project:
  src/main/resources/static/app.js

Fixes:
- Falzoni planning cards are rebuilt from saved production records immediately after Start Production succeeds.
- Falzoni planning cards are rebuilt immediately after completion.
- Cutting planning cards are rebuilt immediately after completion.
- Matching production records tolerates an optional P1_/P2_ prefix in article codes.
- Status selection prefers IN_PROGRESS, then COMPLETED, rather than an arbitrary latest record.

No database files are included. Do not replace data or data-backup.

After copying, stop WMES (Ctrl+C), then run from the folder containing pom.xml:
  mvn clean
  mvn install -DskipTests
  mvn spring-boot:run

Hard-refresh Chrome with Ctrl+F5.

Verification performed: Node JavaScript syntax check passed; ZIP integrity checked.
Maven compilation was not run in this environment.
