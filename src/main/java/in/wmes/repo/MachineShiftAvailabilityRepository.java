package in.wmes.repo;
import in.wmes.domain.MachineShiftAvailability;
import java.time.LocalDate;import java.util.List;import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
public interface MachineShiftAvailabilityRepository extends JpaRepository<MachineShiftAvailability,Long>{
 List<MachineShiftAvailability> findByAvailabilityDateAndShiftNameOrderByMachineNameAsc(LocalDate date,String shiftName);
 Optional<MachineShiftAvailability> findByMachineIdAndAvailabilityDateAndShiftName(Long machineId,LocalDate date,String shiftName);
 Optional<MachineShiftAvailability> findTopByMachineIdAndAvailabilityDateLessThanEqualOrderByAvailabilityDateDesc(Long machineId,LocalDate date);
}
