package in.wmes.repo;

import in.wmes.domain.PlanningRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;

public interface PlanningRecordRepository extends JpaRepository<PlanningRecord, Long> {
    List<PlanningRecord> findAllByOrderByPlanDateDescIdAsc();
    List<PlanningRecord> findByPlanDateOrderByPlanNoAscSlNoAscArticleAscSizeAsc(LocalDate planDate);
    List<PlanningRecord> findByPlanDateAndArticleCodeOrderByPlanNoAscSlNoAscSizeAsc(LocalDate planDate, String articleCode);
    long countByBatchId(String batchId);
    long deleteByPlanDate(LocalDate planDate);
}
