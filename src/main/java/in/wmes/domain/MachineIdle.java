package in.wmes.domain;

import jakarta.persistence.*;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "machine_idle", indexes = {
    @Index(name = "idx_idle_status", columnList = "status"),
    @Index(name = "idx_idle_machine_status", columnList = "machine,status"),
    @Index(name = "idx_idle_start", columnList = "startAt")
})
public class MachineIdle {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 80)
    private String machine;
    @Column(name = "entry_type", length = 30)
    private String entryType;
    @Column(nullable = false, length = 100)
    private String operatorName;
    @Column(nullable = false)
    private LocalDate shiftDate;
    @Column(nullable = false, length = 30)
    private String shift;
    @Column(nullable = false)
    private LocalDateTime startAt;
    private LocalDateTime endAt;
    @Column(nullable = false, length = 60)
    private String reason;
    @Column(length = 1000)
    private String reasonDetails;
    @Column(length = 1000)
    private String remarks;
    @Column(length = 100)
    private String mechanicName;
    @Column(length = 2000)
    private String observation;
    @Column(length = 2000)
    private String correctiveMaintenance;
    private Long idleDurationMinutes;
    @Column(nullable = false, length = 20)
    private String status;
    @Column(nullable = false, length = 80)
    private String createdBy;
    private String closedBy;
    @Column(nullable = false)
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    protected MachineIdle() {}

    public MachineIdle(String machine, String entryType, String operatorName, LocalDate shiftDate, String shift,
                       LocalDateTime startAt, String reason, String reasonDetails, String remarks, String createdBy) {
        this.machine = clean(machine);
        this.entryType = (entryType == null || entryType.isBlank()) ? "MACHINE_IDLE" : entryType.trim().toUpperCase();
        this.operatorName = clean(operatorName);
        this.shiftDate = shiftDate;
        this.shift = clean(shift);
        this.startAt = startAt;
        this.reason = clean(reason);
        this.reasonDetails = cleanNullable(reasonDetails);
        this.remarks = cleanNullable(remarks);
        this.createdBy = createdBy;
        this.status = "OPEN";
        this.createdAt = LocalDateTime.now();
    }

    public void close(LocalDateTime endAt, String mechanicName, String observation,
                      String correctiveMaintenance, String closedBy) {
        if (!"OPEN".equals(status)) throw new IllegalStateException("This idle record is already closed.");
        if (endAt == null || endAt.isBefore(startAt)) throw new IllegalArgumentException("End date and time cannot be before the start date and time.");
        long minutes = Duration.between(startAt, endAt).toMinutes();
        this.endAt = endAt;
        this.idleDurationMinutes = minutes;
        this.mechanicName = cleanNullable(mechanicName);
        this.observation = cleanNullable(observation);
        this.correctiveMaintenance = cleanNullable(correctiveMaintenance);
        this.closedBy = closedBy;
        this.status = "CLOSED";
        this.updatedAt = LocalDateTime.now();
    }

    @PreUpdate protected void onUpdate() { this.updatedAt = LocalDateTime.now(); }
    private static String clean(String value) { return value == null ? null : value.trim(); }
    private static String cleanNullable(String value) { return value == null || value.isBlank() ? null : value.trim(); }

    public Long getId() { return id; }
    public String getMachine() { return machine; }
    public String getEntryType() { return entryType == null ? "MACHINE_IDLE" : entryType; }
    public String getOperatorName() { return operatorName; }
    public LocalDate getShiftDate() { return shiftDate; }
    public String getShift() { return shift; }
    public LocalDateTime getStartAt() { return startAt; }
    public LocalDateTime getEndAt() { return endAt; }
    public String getReason() { return reason; }
    public String getReasonDetails() { return reasonDetails; }
    public String getRemarks() { return remarks; }
    public String getMechanicName() { return mechanicName; }
    public String getObservation() { return observation; }
    public String getCorrectiveMaintenance() { return correctiveMaintenance; }
    public Long getIdleDurationMinutes() { return idleDurationMinutes; }
    public String getStatus() { return status; }
    public String getCreatedBy() { return createdBy; }
    public String getClosedBy() { return closedBy; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
}
