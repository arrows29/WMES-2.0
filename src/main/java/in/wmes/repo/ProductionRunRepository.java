package in.wmes.repo;
import in.wmes.domain.ProductionRun;import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
public interface ProductionRunRepository extends JpaRepository<ProductionRun,Long>{
 List<ProductionRun> findTop200ByOrderByStartAtDesc();
 List<ProductionRun> findByStatusOrderByStartAtDesc(String status);
 long countByStatus(String status);
 boolean existsBySfKey(String sfKey);
 List<ProductionRun> findBySharedSessionId(String sharedSessionId);
 java.util.Optional<ProductionRun> findBySfKey(String sfKey);
}
