package in.wmes.repo;

import in.wmes.domain.MachineAvailabilityHistory;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.time.LocalDate;

public interface MachineAvailabilityHistoryRepository extends JpaRepository<MachineAvailabilityHistory, Long> {
    List<MachineAvailabilityHistory> findTop300ByOrderBySavedAtDesc();
    java.util.Optional<MachineAvailabilityHistory> findTopByMachineIdAndSavedAtBeforeOrderBySavedAtDesc(Long machineId, java.time.LocalDateTime savedAt);
    List<MachineAvailabilityHistory> findByMachineIdAndAvailabilityDateAndShiftNameOrderBySavedAtAsc(Long machineId, LocalDate date, String shiftName);
    List<MachineAvailabilityHistory> findByAvailabilityDateBetweenOrderByAvailabilityDateAscShiftNameAscMachineNameAsc(LocalDate fromDate, LocalDate toDate);
}
