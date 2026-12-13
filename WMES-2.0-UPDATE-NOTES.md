WMES 2.0 – AAAB to AAAF Update

AAAB: Redesigned Currently Running screen with section grouping and clearer machine cards. Displays active production runs and open machine idle/breakdown details.
AAAC: Removed Actual total length field from Falzoni completion; displays only read-only Planned Output.
AAAD: Corrected Folder Size In/Out input layout to aligned equal-width columns.
AAAE: Machine Availability date and shift remain side-by-side; Section selector spans the full available width.
AAAF: Removed operator search input from completion dialog; retained the section-filtered operator dropdown.

Database: No data/ or data-backup/ folders are included. Preserve existing database folders.
Verification: JavaScript syntax checked with Node; ZIP integrity checked after packaging. Maven compilation/live database testing not performed.

AB: Production start is blocked at the backend whenever the selected machine has an OPEN Machine Idle or Machine Breakdown entry. The response is HTTP 409 with a clear instruction to close the idle entry first. This applies to both Falzoni and Cutting production starts. Closing the idle entry allows production to be started again.
