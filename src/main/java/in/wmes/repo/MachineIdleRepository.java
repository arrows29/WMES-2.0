package in.wmes.repo;

import in.wmes.domain.MachineIdle;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MachineIdleRepository extends JpaRepository<MachineIdle, Long> {
    boolean existsByMachineIgnoreCaseAndStatus(String machine, String status);
    List<MachineIdle> findTop300ByOrderByStartAtDesc();
    List<MachineIdle> findTop300ByStatusOrderByStartAtDesc(String status);
    List<MachineIdle> findByStatusOrderByStartAtDesc(String status);
    long countByStatus(String status);
    long countByStartAtBetween(LocalDateTime start, LocalDateTime end);
    List<MachineIdle> findByStartAtBetween(LocalDateTime start, LocalDateTime end);
    long countByCreatedAtBetween(LocalDateTime start, LocalDateTime end);
    long deleteByCreatedAtBetween(LocalDateTime start, LocalDateTime end);
}
