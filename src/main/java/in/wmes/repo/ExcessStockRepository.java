package in.wmes.repo;
import in.wmes.domain.ExcessStock; import org.springframework.data.jpa.repository.JpaRepository; import java.util.*;
public interface ExcessStockRepository extends JpaRepository<ExcessStock,Long>{
 List<ExcessStock> findByAvailableQuantityGreaterThanOrderByCreatedAtAsc(double qty);
 boolean existsBySourceRunKey(String sourceRunKey); List<ExcessStock> findByPlanDate(java.time.LocalDate planDate);
}
