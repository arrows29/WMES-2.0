# WMES 2.0 – A9 to A13 combined update

- A9: Applied fixed-layout, fixed-width production history tables to Falzoni and Cutting; aligned Article/expand controls and added consistent cell separators. Narrow screens retain a horizontal scroll.
- A10: Cutting production details now attempt to retrieve planned size/side quantities for the exact planning date, Article, Plan No. and SL No. and compare them with the recorded actual breakdown. Positive differences are highlighted in red as shortage.
- A11: Added one `Allow L & R Allocation?` YES/NO setting to each Article + Cutting Part Master Data record. Allocation validates matching Cutting Part, descending/equal numeric size, and same-side-only when NO. YES permits either side. Conversion ratio is 1:1; the old size-pair rule UI is removed.
- A12: Fully consumed excess and fully covered shortages are excluded from open lists and exposed in separate history lists. Partial records remain open. Allocation updates are transactional.
- A13: Removed the Record Cutting Difference and Approved Size Substitution Rules panels and their browser-side handlers from Shortage & Excess Management.

Database files and Maven build output are excluded. Keep the existing `data` and `data-backup` directories. Run a clean Maven build and operationally test allocation rules, shortage/excess history, and size-wise Cutting detail on the Windows machine before production use.
