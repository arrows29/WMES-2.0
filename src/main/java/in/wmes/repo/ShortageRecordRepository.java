package in.wmes.repo;
import in.wmes.domain.ShortageRecord; import org.springframework.data.jpa.repository.JpaRepository; import java.util.*;
public interface ShortageRecordRepository extends JpaRepository<ShortageRecord,Long>{ List<ShortageRecord> findByStatusNotOrderByCreatedAtAsc(String status); List<ShortageRecord> findByArticleCodeAndStatusNotOrderByCreatedAtAsc(String article,String status);
 boolean existsBySourceRunKey(String sourceRunKey); List<ShortageRecord> findByPlanDate(java.time.LocalDate planDate); List<ShortageRecord> findByStatusNotInOrderByCreatedAtAsc(Collection<String> statuses); List<ShortageRecord> findByArticleCodeAndStatusNotInOrderByCreatedAtAsc(String article,Collection<String> statuses); }
