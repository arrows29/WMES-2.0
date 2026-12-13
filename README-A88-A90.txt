WMES 2.0 A88-A90 Source Update

1. Stop WMES.
2. Extract this archive into a separate test folder.
3. Copy your existing data and data-backup folders into that test project only after making an untouched backup.
4. Open PowerShell in the project root.
5. Run: mvn clean package
6. Run: mvn spring-boot:run

Do not replace your production project until the changes are tested. This ZIP excludes data/, data-backup/ and target/.
