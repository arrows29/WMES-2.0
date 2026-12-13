# WMES 2.0 database migration compatibility fix

This update fixes startup failure when an existing H2 database contains factory
machine rows created before the `section` field was introduced.

What changed:
- `FactoryMachine.section` is nullable at the database-schema level during migration.
- The Java getter treats a missing legacy value as `FALZONI`.
- New/updated machine assignments continue to support `FALZONI` and `CUTTING`.

This update does not include or replace the `data/` or `data-backup/` folders.
Keep your existing database files. Do not delete or reset them.
