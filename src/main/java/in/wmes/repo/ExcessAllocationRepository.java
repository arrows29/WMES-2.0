package in.wmes.repo;
import in.wmes.domain.ExcessAllocation;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface ExcessAllocationRepository extends JpaRepository<ExcessAllocation,Long> { List<ExcessAllocation> findByExcessStockId(Long excessStockId); }
