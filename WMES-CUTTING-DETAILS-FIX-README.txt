WMES 2.0 – Cutting production record details button fix

Every row under “In-progress / recent Cutting production” now has an explicit “View details” button, including IN_PROGRESS records. IN_PROGRESS records retain a separate “Complete” button. Existing row-click behavior remains available.

Install: Stop WMES, extract this ZIP, copy src/main/resources/static/app.js into the same location in your project, then from the folder containing pom.xml run: mvn clean; mvn install -DskipTests; mvn spring-boot:run. Hard refresh with Ctrl+F5. Do not replace data or data-backup.
