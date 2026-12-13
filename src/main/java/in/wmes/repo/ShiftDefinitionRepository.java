package in.wmes.repo;
import in.wmes.domain.ShiftDefinition;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
public interface ShiftDefinitionRepository extends JpaRepository<ShiftDefinition,Long>{boolean existsByNameIgnoreCase(String name);java.util.Optional<ShiftDefinition> findByNameIgnoreCase(String name);List<ShiftDefinition> findByActiveTrueOrderByStartTimeAsc();}
