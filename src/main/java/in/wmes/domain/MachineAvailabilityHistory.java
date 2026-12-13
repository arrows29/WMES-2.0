package in.wmes.domain;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "machine_availability_history", indexes = {
    @Index(name = "idx_machine_avail_history_saved", columnList = "saved_at"),
    @Index(name = "idx_machine_avail_history_date_shift", columnList = "availability_date,shift_name")
})
public class MachineAvailabilityHistory {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "machine_id") private Long machineId;
    @Column(name = "machine_name", nullable = false, length = 100) private String machineName;
    @Column(nullable = false, length = 40) private String section;
    @Column(name = "availability_date", nullable = false) private LocalDate availabilityDate;
    @Column(name = "shift_name", nullable = false, length = 60) private String shiftName;
    @Column(nullable = false, length = 20) private String availability;
    @Column(length = 500) private String remarks;
    @Column(name = "operator_name", length = 100) private String operatorName;
    @Column(name = "saved_at", nullable = false) private LocalDateTime savedAt;
    @Column(name = "saved_by", length = 100) private String savedBy;

    protected MachineAvailabilityHistory() {}

    public MachineAvailabilityHistory(Long machineId, String machineName, String section,
            LocalDate availabilityDate, String shiftName, String availability,
            String remarks, String savedBy) { this(machineId,machineName,section,availabilityDate,shiftName,availability,remarks,savedBy,null); }

    public MachineAvailabilityHistory(Long machineId, String machineName, String section,
            LocalDate availabilityDate, String shiftName, String availability,
            String remarks, String savedBy, String operatorName) {
        this.machineId = machineId;
        this.machineName = machineName;
        this.section = section;
        this.availabilityDate = availabilityDate;
        this.shiftName = shiftName;
        this.availability = availability;
        this.remarks = remarks;
        this.operatorName = operatorName;
        this.savedAt = LocalDateTime.now();
        this.savedBy = savedBy;
    }

    public Long getId() { return id; }
    public Long getMachineId() { return machineId; }
    public String getMachineName() { return machineName; }
    public String getSection() { return section; }
    public LocalDate getAvailabilityDate() { return availabilityDate; }
    public String getShiftName() { return shiftName; }
    public String getAvailability() { return availability; }
    public String getRemarks() { return remarks; }
    public String getOperatorName() { return operatorName; }
    public LocalDateTime getSavedAt() { return savedAt; }
    public String getSavedBy() { return savedBy; }
}
