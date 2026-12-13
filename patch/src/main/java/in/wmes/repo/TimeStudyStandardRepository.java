package in.wmes.repo;

import in.wmes.domain.TimeStudyStandard;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface TimeStudyStandardRepository extends JpaRepository<TimeStudyStandard, Long> {
    List<TimeStudyStandard> findByActiveTrueOrderByArticleCodeAscPartTypeAscPartNameAsc();
    boolean existsByArticleCodeIgnoreCaseAndPartTypeIgnoreCaseAndPartNameIgnoreCaseAndActiveTrue(String articleCode, String partType, String partName);
}
