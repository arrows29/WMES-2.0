# WMES 2.0 – production details, inventory deletion and Article linking update

- Article linking eligibility now checks Folder Size only. Application is no longer used as a matching condition in either candidate discovery or server-side link validation.
- Link Article dialog helper text updated to describe Folder Size matching only.
- Completed production rows' explicit View details buttons now open the detail dialog. Row-click details remain available for Falzoni and Cutting records.
- Production detail dialog includes the production ID/key, shared session, machine/operator/shift, start/end timestamps, completion information, planned/actual quantities and lengths, size-wise output and remarks where available.
- Admin users can delete unallocated excess inventory records and untouched pending shortage records from Inventory & Shortage Management.
- Backend restricts deletion to administrators. Excess already allocated/partially used and shortages already allocated or progressed into supplementary production are protected to avoid corrupting stock/shortage balances.
- JavaScript syntax and ZIP integrity checked. Maven compilation was not run in this environment; please run `mvn clean` and `mvn install -DskipTests` locally.
