package in.wmes.api;

import in.wmes.domain.*;
import in.wmes.repo.*;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.Duration;
import java.util.*;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.format.annotation.DateTimeFormat;

@RestController
@RequestMapping("/api/machine-availability")
public class MachineAvailabilityController {
    private final FactoryMachineRepository machines;
    private final ShiftDefinitionRepository shifts;
    private final MachineShiftAvailabilityRepository records;
    private final MachineAvailabilityHistoryRepository history;
    private final AppUserRepository users;

    public MachineAvailabilityController(FactoryMachineRepository machines,
            ShiftDefinitionRepository shifts, MachineShiftAvailabilityRepository records,
            MachineAvailabilityHistoryRepository history, AppUserRepository users) {
        this.machines = machines;
        this.shifts = shifts;
        this.records = records;
        this.history = history; this.users = users;
    }

    public record UpdateRequest(Long machineId, LocalDate date, String shift, String availability, String remarks, String operatorName) {}

    @GetMapping
    public ResponseEntity<?> list(@RequestParam LocalDate date, @RequestParam String shift,
            @RequestParam(required = false) String section, Authentication auth) {
        if (!isSupervisorOrAdmin(auth)) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Only supervisors and administrators can access machine assignments."));
        Map<Long, MachineShiftAvailability> saved = new HashMap<>();
        records.findByAvailabilityDateAndShiftNameOrderByMachineNameAsc(date, shift)
                .forEach(x -> saved.put(x.getMachineId(), x));
        ShiftDefinition shiftDef = shifts.findByNameIgnoreCase(shift).orElse(null);
        LocalDateTime editUntil = null;
        boolean editable = shiftDef != null;
        List<Map<String, Object>> result = machines.findByActiveTrueOrderByNameAsc().stream()
                .filter(m -> section == null || section.isBlank() || section.equalsIgnoreCase(m.getSection()))
                .map(m -> {
                    MachineShiftAvailability x = saved.get(m.getId());
                    Map<String, Object> v = new LinkedHashMap<>();
                    v.put("machineId", m.getId());
                    v.put("machineName", m.getName());
                    v.put("section", m.getSection());
                    LocalDateTime currentShiftStart = shiftDef == null ? date.atStartOfDay() : date.atTime(shiftDef.getStartTime());
                    MachineAvailabilityHistory previousShiftEvent = x == null
                            ? history.findTopByMachineIdAndSavedAtBeforeOrderBySavedAtDesc(m.getId(), currentShiftStart).orElse(null) : null;
                    MachineShiftAvailability legacyCarry = x == null && previousShiftEvent == null
                            ? records.findTopByMachineIdAndAvailabilityDateLessThanEqualOrderByAvailabilityDateDesc(m.getId(), date.minusDays(1)).orElse(null) : null;
                    String carriedOperator = x != null ? Objects.toString(x.getOperatorName(), "")
                            : previousShiftEvent != null ? Objects.toString(previousShiftEvent.getOperatorName(), "")
                            : legacyCarry != null ? Objects.toString(legacyCarry.getOperatorName(), "") : "";
                    String currentAvailability = x != null ? x.getAvailability()
                            : previousShiftEvent != null ? previousShiftEvent.getAvailability()
                            : legacyCarry != null ? legacyCarry.getAvailability() : "AVAILABLE";
                    v.put("operatorName", carriedOperator);
                    v.put("availability", currentAvailability);
                    v.put("availableForProduction", "AVAILABLE".equalsIgnoreCase(currentAvailability));
                    v.put("remarks", x != null ? Objects.toString(x.getRemarks(), "")
                            : previousShiftEvent != null ? Objects.toString(previousShiftEvent.getRemarks(), "")
                            : legacyCarry != null ? Objects.toString(legacyCarry.getRemarks(), "") : "");
                    List<MachineAvailabilityHistory> shiftEvents = history.findByMachineIdAndAvailabilityDateAndShiftNameOrderBySavedAtAsc(m.getId(), date, shift);
                    MachineAvailabilityHistory latestEvent = shiftEvents.isEmpty() ? null : shiftEvents.get(shiftEvents.size() - 1);
                    String savedBy = latestEvent == null ? "" : Objects.toString(latestEvent.getSavedBy(), "");
                    String currentSupervisor = auth == null ? "" : auth.getName();
                    // A93: handover is shift-to-shift, not supervisor-login-to-supervisor-login.
                    // Any available machine without a completed operator assignment in THIS shift
                    // remains pending (yellow). Previous shift values are carried forward visibly.
                    String effectiveOperator = carriedOperator;
                    boolean pendingReview = "AVAILABLE".equalsIgnoreCase(currentAvailability)
                            && (x == null || effectiveOperator.isBlank());
                    v.put("lastSavedBy", savedBy);
                    v.put("pendingReview", pendingReview);
                    v.put("reviewState", "UNAVAILABLE".equalsIgnoreCase(currentAvailability) ? "UNAVAILABLE" : (pendingReview ? "PENDING_REVIEW" : "REVIEWED"));
                    v.put("recordId", x == null ? null : x.getId());
                    v.put("editable", editable);
                    v.put("editUntil", editUntil == null ? null : editUntil.toString());
                    return v;
                }).toList();
        Map<String,Object> response = new LinkedHashMap<>();
        response.put("operators", users.findByActiveTrueAndRoleNotOrderByUsernameAsc("ADMIN").stream().filter(u -> u.getRole().equalsIgnoreCase("OPERATOR") && (section == null || section.isBlank() || section.equalsIgnoreCase(u.getSection()))).map(u -> Map.of("username",u.getUsername(),"section",Objects.toString(u.getSection(),""))).toList());
        response.put("date", date.toString()); response.put("shift", shift);
        response.put("machines", result); response.put("editable", editable);
        response.put("editUntil", editUntil == null ? null : editUntil.toString());
        response.put("message", shiftDef == null ? "Shift timing is not configured." : "Availability can be updated throughout the shift. Every change is timestamped in history.");
        return ResponseEntity.ok(response);
    }

    /** A139: machines currently assigned to the authenticated operator for a shift. */
    @GetMapping("/my-machines")
    public ResponseEntity<?> myMachines(@RequestParam LocalDate date, @RequestParam String shift,
            @RequestParam String section, Authentication auth) {
        if (auth == null || auth.getName() == null)
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Please sign in again."));
        AppUser signedIn = users.findByUsername(auth.getName()).orElse(null);
        if (signedIn == null || !"OPERATOR".equalsIgnoreCase(signedIn.getRole()))
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "This endpoint is only for operator accounts."));
        List<Map<String,Object>> assigned = new ArrayList<>();
        for (MachineShiftAvailability row : records.findByAvailabilityDateAndShiftNameOrderByMachineNameAsc(date, shift)) {
            if (!auth.getName().equalsIgnoreCase(Objects.toString(row.getOperatorName(), ""))) continue;
            if (!"AVAILABLE".equalsIgnoreCase(Objects.toString(row.getAvailability(), ""))) continue;
            FactoryMachine machine = machines.findById(row.getMachineId()).orElse(null);
            if (machine == null || !machine.isActive()) continue;
            if (section != null && !section.isBlank() && !section.equalsIgnoreCase(machine.getSection())) continue;
            Map<String,Object> item = new LinkedHashMap<>();
            item.put("id", machine.getId()); item.put("name", machine.getName());
            item.put("section", machine.getSection()); assigned.add(item);
        }
        return ResponseEntity.ok(Map.of("machines", assigned, "operator", auth.getName(), "date", date.toString(), "shift", shift));
    }

    @GetMapping("/operator-at")
    public ResponseEntity<?> operatorAt(@RequestParam Long machineId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam String shift,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime startAt) {
        FactoryMachine machine = machines.findById(machineId).orElse(null);
        if (machine == null) return ResponseEntity.notFound().build();
        // For an overnight shift, the availability record belongs to the date on which
        // the shift started, even when production begins after midnight.
        ShiftDefinition shiftDefinition = shifts.findByNameIgnoreCase(shift).orElse(null);
        if (shiftDefinition == null) return ResponseEntity.badRequest().body(Map.of("error", "The selected shift is not configured."));
        if (!shiftDefinition.getEndTime().isAfter(shiftDefinition.getStartTime())
                && !startAt.toLocalTime().isAfter(shiftDefinition.getEndTime())) date = date.minusDays(1);
        List<MachineAvailabilityHistory> events = history
                .findByMachineIdAndAvailabilityDateAndShiftNameOrderBySavedAtAsc(machineId, date, shift);
        MachineAvailabilityHistory effective = events.stream()
                .filter(e -> !e.getSavedAt().isAfter(startAt))
                .max(Comparator.comparing(MachineAvailabilityHistory::getSavedAt)).orElse(null);
        String operator;
        if (effective != null) {
            operator = Objects.toString(effective.getOperatorName(), "");
        } else if (events.isEmpty()) {
            // Backward-compatible fallback for legacy records created before timestamped history.
            operator = records.findByMachineIdAndAvailabilityDateAndShiftName(machineId, date, shift)
                    .map(MachineShiftAvailability::getOperatorName).orElse("");
        } else {
            // A later change exists, but no assignment was effective yet at the requested time.
            operator = "";
        }
        return ResponseEntity.ok(Map.of("machineId", machineId, "operatorName", operator,
                "assigned", !operator.isBlank(), "effectiveAt", startAt.toString()));
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> save(@RequestBody UpdateRequest r, Authentication auth) {
        if (!isSupervisorOrAdmin(auth)) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Only supervisors and administrators can assign operators or machine availability."));
        if (r.machineId() == null || r.date() == null || r.shift() == null || r.shift().isBlank())
            return ResponseEntity.badRequest().body(Map.of("error", "Machine, date and shift are required."));
        if (!Set.of("AVAILABLE", "UNAVAILABLE").contains(Objects.toString(r.availability(), "")))
            return ResponseEntity.badRequest().body(Map.of("error", "Availability must be AVAILABLE or UNAVAILABLE."));
        String remarks = r.remarks() == null ? "" : r.remarks().trim();
        if ("UNAVAILABLE".equals(r.availability()) && remarks.isBlank())
            return ResponseEntity.badRequest().body(Map.of("error", "Enter a reason in Remarks when a machine is unavailable."));
        ShiftDefinition shiftDef = shifts.findByNameIgnoreCase(r.shift()).orElse(null);
        if (shiftDef == null) return ResponseEntity.badRequest().body(Map.of("error", "The selected shift is not configured."));
        FactoryMachine m = machines.findById(r.machineId()).orElse(null);
        if (m == null) return ResponseEntity.notFound().build();
        MachineShiftAvailability x = records.findByMachineIdAndAvailabilityDateAndShiftName(m.getId(), r.date(), r.shift())
                .orElseGet(() -> new MachineShiftAvailability(m.getId(), m.getName(), r.date(), r.shift()));
        String operator = r.operatorName() == null ? "" : r.operatorName().trim();
        if (!operator.isBlank() && users.findByUsername(operator).filter(u -> u.isActive() && "OPERATOR".equalsIgnoreCase(u.getRole()) && m.getSection().equalsIgnoreCase(u.getSection())).isEmpty())
            return ResponseEntity.badRequest().body(Map.of("error", "Select an active operator assigned to the machine section."));
        x.update(r.availability(), false, remarks, operator.isBlank() ? null : operator);
        records.save(x);
        history.save(new MachineAvailabilityHistory(m.getId(), m.getName(), m.getSection(), r.date(),
                r.shift(), r.availability(), remarks, auth == null ? "system" : auth.getName(), operator));
        return ResponseEntity.ok(Map.of("message", "Machine availability updated and history recorded.", "id", x.getId()));
    }

    @GetMapping("/history")
    public ResponseEntity<?> history(Authentication auth) {
        if (!isSupervisorOrAdmin(auth)) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Only supervisors and administrators can view machine assignment history."));
        return ResponseEntity.ok(history.findTop300ByOrderBySavedAtDesc());
    }

    @DeleteMapping("/history/{id}")
    public ResponseEntity<?> deleteHistory(@PathVariable Long id, Authentication auth) {
        if (!isAdmin(auth)) return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", "Only administrators can delete machine availability history."));
        if (!history.existsById(id)) return ResponseEntity.notFound().build();
        history.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "Machine availability history record deleted."));
    }

    @GetMapping("/calculation")
    public ResponseEntity<?> calculation(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) String section,
            @RequestParam(required = false) Long machineId,
            @RequestParam(required = false) String shift, Authentication auth) {
        if (!isSupervisorOrAdmin(auth)) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Only supervisors and administrators can view machine availability calculations."));
        if (toDate.isBefore(fromDate)) return ResponseEntity.badRequest().body(Map.of("error", "To Date must be on or after From Date."));

        // A94: read full history so an unavailable state saved before From Date is not lost.
        LocalDateTime rangeStart = fromDate.atStartOfDay();
        LocalDateTime now = LocalDateTime.now(ZoneId.of("Asia/Kolkata"));
        LocalDateTime requestedEnd = toDate.plusDays(1).atStartOfDay();
        LocalDateTime rangeEnd = requestedEnd.isAfter(now) ? now : requestedEnd;
        if (!rangeEnd.isAfter(rangeStart)) return ResponseEntity.badRequest().body(Map.of("error", "The selected date range is in the future."));

        List<MachineAvailabilityHistory> allHistory = history.findAll().stream()
                .filter(h -> h.getMachineId() != null)
                .filter(h -> section == null || section.isBlank() || section.equalsIgnoreCase(h.getSection()))
                .filter(h -> machineId == null || machineId.equals(h.getMachineId()))
                .sorted(Comparator.comparing(MachineAvailabilityHistory::getSavedAt))
                .toList();
        Map<Long, List<MachineAvailabilityHistory>> byMachine = new LinkedHashMap<>();
        for (MachineAvailabilityHistory event : allHistory) byMachine.computeIfAbsent(event.getMachineId(), k -> new ArrayList<>()).add(event);
        List<ShiftDefinition> activeShifts = shifts.findByActiveTrueOrderByStartTimeAsc();
        List<Map<String, Object>> result = new ArrayList<>();
        long totalWindows = 0, totalEvents = 0;

        for (Map.Entry<Long, List<MachineAvailabilityHistory>> entry : byMachine.entrySet()) {
            Long id = entry.getKey();
            List<MachineAvailabilityHistory> events = entry.getValue();
            if (events.isEmpty()) continue;
            MachineAvailabilityHistory latest = events.get(events.size() - 1);
            long scheduledMinutes = 0;
            long scheduledUnavailableMinutes = 0;
            long recordedWindows = 0;

            // Build the configured shift windows for the requested date range.
            // Merge overlaps so scheduled time and unavailable time are never counted twice.
            List<Map.Entry<LocalDateTime, LocalDateTime>> windows = new ArrayList<>();
            List<ShiftDefinition> scopedShifts = activeShifts.stream()
                    .filter(def -> shift == null || shift.isBlank() || "ALL".equalsIgnoreCase(shift)
                            || shift.equalsIgnoreCase(def.getName())).toList();
            for (LocalDate day = fromDate.minusDays(1); !day.isAfter(toDate); day = day.plusDays(1)) {
                for (ShiftDefinition def : scopedShifts) {
                    LocalDateTime shiftStart = day.atTime(def.getStartTime());
                    LocalDateTime shiftEnd = day.atTime(def.getEndTime());
                    if (!shiftEnd.isAfter(shiftStart)) shiftEnd = shiftEnd.plusDays(1);
                    LocalDateTime windowStart = shiftStart.isAfter(rangeStart) ? shiftStart : rangeStart;
                    LocalDateTime windowEnd = shiftEnd.isBefore(rangeEnd) ? shiftEnd : rangeEnd;
                    if (windowEnd.isAfter(windowStart))
                        windows.add(new AbstractMap.SimpleEntry<>(windowStart, windowEnd));
                }
            }
            windows.sort(Map.Entry.comparingByKey());
            List<Map.Entry<LocalDateTime, LocalDateTime>> mergedWindows = new ArrayList<>();
            for (Map.Entry<LocalDateTime, LocalDateTime> w : windows) {
                if (mergedWindows.isEmpty() || w.getKey().isAfter(mergedWindows.get(mergedWindows.size()-1).getValue())) {
                    mergedWindows.add(new AbstractMap.SimpleEntry<>(w.getKey(), w.getValue()));
                } else {
                    Map.Entry<LocalDateTime, LocalDateTime> lastWindow = mergedWindows.remove(mergedWindows.size()-1);
                    LocalDateTime mergedEnd = w.getValue().isAfter(lastWindow.getValue()) ? w.getValue() : lastWindow.getValue();
                    mergedWindows.add(new AbstractMap.SimpleEntry<>(lastWindow.getKey(), mergedEnd));
                }
            }
            for (Map.Entry<LocalDateTime, LocalDateTime> window : mergedWindows) {
                LocalDateTime windowStart = window.getKey(), windowEnd = window.getValue();
                scheduledMinutes += Duration.between(windowStart, windowEnd).toMinutes();
                recordedWindows++;
                for (int i = 0; i < events.size(); i++) {
                    MachineAvailabilityHistory event = events.get(i);
                    if (!"UNAVAILABLE".equalsIgnoreCase(event.getAvailability())) continue;
                    LocalDateTime intervalStart = event.getSavedAt();
                    LocalDateTime intervalEnd = i + 1 < events.size() ? events.get(i + 1).getSavedAt() : now;
                    LocalDateTime overlapStart = intervalStart.isAfter(windowStart) ? intervalStart : windowStart;
                    LocalDateTime overlapEnd = intervalEnd.isBefore(windowEnd) ? intervalEnd : windowEnd;
                    if (overlapEnd.isAfter(overlapStart))
                        scheduledUnavailableMinutes += Duration.between(overlapStart, overlapEnd).toMinutes();
                }
            }
            if (recordedWindows == 0) continue;
            long availableMinutes = Math.max(0, scheduledMinutes - scheduledUnavailableMinutes);
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("machineId", id);
            row.put("machineName", latest.getMachineName());
            row.put("section", latest.getSection());
            row.put("recordedShifts", recordedWindows);
            row.put("scheduledMinutes", scheduledMinutes);
            row.put("availableMinutes", availableMinutes);
            row.put("unavailableMinutes", scheduledUnavailableMinutes);
            row.put("scheduledUnavailableMinutes", scheduledUnavailableMinutes);
            row.put("availabilityPercent", scheduledMinutes == 0 ? 0 : Math.round(availableMinutes * 10000.0 / scheduledMinutes) / 100.0);
            MachineAvailabilityHistory last = events.get(events.size() - 1);
            row.put("unavailableSince", "UNAVAILABLE".equalsIgnoreCase(last.getAvailability()) ? last.getSavedAt().toString() : null);
            result.add(row);
            totalWindows += recordedWindows;
            totalEvents += events.size();
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("fromDate", fromDate);
        out.put("toDate", toDate);
        out.put("selectedShift", shift == null || shift.isBlank() ? "ALL" : shift);
        out.put("availableShifts", activeShifts.stream().map(ShiftDefinition::getName).toList());
        out.put("calculatedThrough", now.toString());
        out.put("basis", "Supervisor Machine Availability Assignment History is the source of truth. Available Time is scheduled shift time minus unavailable time. Unavailable Time counts only the overlap between supervisor Unavailable assignments and configured shift windows in the selected date range/shift; overlapping shift windows are merged to prevent double-counting.");
        out.put("machines", result);
        out.put("recordedMachineShifts", totalWindows);
        out.put("changeEvents", totalEvents);
        return ResponseEntity.ok(out);
    }

    private String latestAvailability(List<MachineAvailabilityHistory> events) {
        return events.isEmpty() ? "" : events.get(events.size() - 1).getAvailability();
    }

    private boolean isSupervisorOrAdmin(Authentication auth) {
        return auth != null && auth.getAuthorities().stream().anyMatch(a -> Set.of("ROLE_ADMIN", "ROLE_SUPERVISOR").contains(a.getAuthority()));
    }

    private boolean isAdmin(Authentication auth) {
        return auth != null && auth.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }
}
