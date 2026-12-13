package in.wmes.repo;
import in.wmes.domain.FactoryMachine;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
public interface FactoryMachineRepository extends JpaRepository<FactoryMachine,Long>{boolean existsByNameIgnoreCase(String name); java.util.Optional<FactoryMachine> findByNameIgnoreCase(String name); long countByActiveTrue();List<FactoryMachine> findByActiveTrueOrderByNameAsc();}
