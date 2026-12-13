# Falzoni Link Article UI correction

- Link Article is rendered directly on each SF Part card only while that SF Part has an IN_PROGRESS production run.
- Complete and Link Article are separate actions on the in-progress card.
- Link Article dialog uses guided Planning Date, Article and SF Part selectors with icons and explanatory text.
- Selecting an SF Part opens a second confirmation dialog; linking is not submitted until Confirm Add is clicked.
- Candidate filtering continues to use the backend endpoint, which filters by matching Application and Folder Size and returns Articles planned on the selected date.
- Linked records continue to inherit original session start date/time, machine, operator, second operator and shift through the backend.
- Validation performed: Node.js syntax check passed; ZIP integrity checked.
- Maven build/database integration was not run in this environment.
