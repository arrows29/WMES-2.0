package in.wmes.repo;
import in.wmes.domain.SizeCompatibility; import org.springframework.data.jpa.repository.JpaRepository; import java.util.*;
public interface SizeCompatibilityRepository extends JpaRepository<SizeCompatibility,Long>{ Optional<SizeCompatibility> findBySourceSizeSideIgnoreCaseAndTargetSizeSideIgnoreCaseAndActiveTrue(String source,String target); List<SizeCompatibility> findByActiveTrueOrderBySourceSizeSideAscTargetSizeSideAsc(); }
