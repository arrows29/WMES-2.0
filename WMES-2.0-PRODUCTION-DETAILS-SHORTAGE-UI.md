# WMES 2.0 – Production details and shortage status update

## UI changes
- Clicking an In Progress or Completed production row/card opens a production details dialogue.
- The dialogue shows Article Code, component, status, machine, starting operator, second operator, shift, start/end times, user audit fields, planned/actual output, Application, Folder Size, size-wise cutting output (when present), and completion remarks.
- In-progress records retain a separate Complete Production action.

## Shortage visibility
- Falzoni SF Part cards check open shortage records for their mapped Cutting Parts.
- Cutting Part cards check open shortage records for that specific Cutting Part.
- An unresolved shortage takes priority over a normal Completed label.
- A shortage card opens the corresponding supplementary production-start form with machine, shift, operator and second-operator selection.
- Supplementary runs use a unique `SUPP-<shortageId>` suffix so the existing production record is not overwritten and the normal duplicate-run guard does not block a supplementary start.
- Once supplementary production is in progress, the card displays In Progress and offers Complete.

## Preserved requirements
- Multi-Article linking continues to require both Application and Folder Size compatibility.
- Existing database folders are excluded from this source-only ZIP and must be preserved.

## Important workflow limitation
This update provides shortage visibility and the supplementary Falzoni/Cutting start-entry UI. It does not yet implement the full shortage lifecycle linking supplementary Falzoni output to supplementary Cutting completion and closing the original shortage automatically. The current shortage record remains open until that workflow is implemented and tested.

## Verification
- JavaScript syntax checked with Node.js: passed.
- ZIP integrity: checked.
- Maven build: not run in this environment; verify with `mvn clean` and `mvn install -DskipTests` on the Windows machine.
