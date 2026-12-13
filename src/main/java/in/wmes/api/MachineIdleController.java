package in.wmes.api;

import in.wmes.domain.MachineIdle;
import in.wmes.repo.MachineIdleRepository;
import in.wmes.repo.MachineIdleDeletionAuditRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/falzoni/idle")
public class MachineIdleController {
    private final MachineIdleRepository idles;
    private final MachineIdleDeletionAuditRepository deletionAudits;
    private final ObjectMapper mapper;
    public MachineIdleController(MachineIdleRepository idles, MachineIdleDeletionAuditRepository deletionAudits, ObjectMapper mapper) { this.idles = idles; this.deletionAudits=deletionAudits; this.mapper=mapper; }

    public record StartRequest(@NotBlank String machine, String entryType, @NotBlank String operatorName,
        @NotNull LocalDate shiftDate, @NotBlank String shift, @NotNull LocalDateTime startAt,
        @NotBlank String reason, String reasonDetails, @NotBlank String remarks) {}
    public record CloseRequest(@NotNull LocalDateTime endAt, String mechanicName,
        String observation, String correctiveMaintenance) {}

    @GetMapping
    public List<MachineIdle> list(@RequestParam(required = false) String status) {
        if (status == null || status.isBlank()) return idles.findTop300ByOrderByStartAtDesc();
        return idles.findTop300ByStatusOrderByStartAtDesc(status.trim().toUpperCase());
    }

    @GetMapping("/bulk-delete/preview")
    public ResponseEntity<?> bulkDeletePreview(@RequestParam LocalDate fromDate,@RequestParam LocalDate toDate,Authentication auth) {
        if(!isAdmin(auth)) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error","Only administrators can bulk-delete machine idle/breakdown entries."));
        if(toDate.isBefore(fromDate)) return ResponseEntity.badRequest().body(Map.of("error","To Date cannot be before From Date."));
        LocalDateTime from=fromDate.atStartOfDay(),to=toDate.plusDays(1).atStartOfDay().minusNanos(1);
        return ResponseEntity.ok(Map.of("fromDate",fromDate.toString(),"toDate",toDate.toString(),"recordsToDelete",idles.countByCreatedAtBetween(from,to)));
    }

    @DeleteMapping("/bulk-delete") @Transactional
    public ResponseEntity<?> bulkDelete(@RequestParam LocalDate fromDate,@RequestParam LocalDate toDate,Authentication auth) {
        if(!isAdmin(auth)) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error","Only administrators can bulk-delete machine idle/breakdown entries."));
        if(toDate.isBefore(fromDate)) return ResponseEntity.badRequest().body(Map.of("error","To Date cannot be before From Date."));
        LocalDateTime from=fromDate.atStartOfDay(),to=toDate.plusDays(1).atStartOfDay().minusNanos(1);
        long count=idles.countByCreatedAtBetween(from,to);
        long deleted=idles.deleteByCreatedAtBetween(from,to);
        return ResponseEntity.ok(Map.of("message","Machine idle/breakdown entries permanently deleted.","recordsDeleted",deleted,"recordsMatched",count));
    }

    private boolean isAdmin(Authentication auth){return auth!=null && auth.getAuthorities().stream().anyMatch(a->"ROLE_ADMIN".equals(a.getAuthority()) || "ADMIN".equals(a.getAuthority()));}

    @GetMapping("/summary")
    public Map<String, Object> summary() {
        LocalDate today = LocalDate.now();
        LocalDateTime from = today.atStartOfDay();
        LocalDateTime to = today.plusDays(1).atStartOfDay().minusNanos(1);
        LocalDateTime now = LocalDateTime.now();
        long todayMinutes = idles.findTop300ByOrderByStartAtDesc().stream().mapToLong(x -> {
            LocalDateTime intervalEnd = x.getEndAt() == null ? now : x.getEndAt();
            LocalDateTime overlapStart = x.getStartAt().isAfter(from) ? x.getStartAt() : from;
            LocalDateTime overlapEnd = intervalEnd.isBefore(to) ? intervalEnd : to;
            return overlapEnd.isAfter(overlapStart)
                ? java.time.Duration.between(overlapStart, overlapEnd).toMinutes() : 0L;
        }).sum();
        return Map.of("open", idles.countByStatus("OPEN"), "todayRecords", idles.countByStartAtBetween(from, to),
            "todayIdleMinutes", todayMinutes);
    }

    @PostMapping("/start")
    public ResponseEntity<?> start(@Valid @RequestBody StartRequest request, Authentication auth) {
        String machine = request.machine().trim();
        if (idles.existsByMachineIgnoreCaseAndStatus(machine, "OPEN")) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(Map.of("error", "This machine already has an open idle entry. Close the existing entry before creating another."));
        }
        if (request.startAt().toLocalDate().isBefore(request.shiftDate().minusDays(1)) ||
            request.startAt().toLocalDate().isAfter(request.shiftDate().plusDays(1))) {
            return ResponseEntity.badRequest().body(Map.of("error", "Idle start date must be within one day of the selected shift date."));
        }
        String entryType = request.entryType() == null || request.entryType().isBlank() ? "MACHINE_IDLE" : request.entryType().trim().toUpperCase();
        if (!entryType.equals("MACHINE_IDLE") && !entryType.equals("MACHINE_BREAKDOWN")) {
            return ResponseEntity.badRequest().body(Map.of("error", "Select Machine Idle or Machine Breakdown."));
        }
        MachineIdle saved = idles.save(new MachineIdle(machine, entryType, request.operatorName(), request.shiftDate(),
            request.shift(), request.startAt(), request.reason(), request.reasonDetails(), request.remarks(), auth.getName()));
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<?> delete(@PathVariable Long id, Authentication auth) {
        MachineIdle idle=idles.findById(id).orElse(null);
        if(idle==null)return ResponseEntity.notFound().build();
        try {
            String snapshot=mapper.writeValueAsString(idle);
            deletionAudits.save(new in.wmes.domain.MachineIdleDeletionAudit(id,snapshot,auth==null?"unknown":auth.getName()));
            idles.delete(idle);
            return ResponseEntity.ok(Map.of("message","Idle history record deleted and deletion audit saved."));
        } catch(Exception ex) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("error","Could not delete idle record. No record was removed."));
        }
    }

    @PostMapping("/{id}/close")
    public ResponseEntity<?> close(@PathVariable Long id, @Valid @RequestBody CloseRequest request, Authentication auth) {
        MachineIdle idle = idles.findById(id).orElse(null);
        if (idle == null) return ResponseEntity.notFound().build();
        try {
            idle.close(request.endAt(), request.mechanicName(), "MACHINE_BREAKDOWN".equals(idle.getEntryType()) ? request.observation() : null, "MACHINE_BREAKDOWN".equals(idle.getEntryType()) ? request.correctiveMaintenance() : null, auth.getName());
            return ResponseEntity.ok(idles.save(idle));
        } catch (IllegalArgumentException | IllegalStateException ex) {
            return ResponseEntity.badRequest().body(Map.of("error", ex.getMessage()));
        }
    }
}
