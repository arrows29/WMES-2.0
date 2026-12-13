package in.wmes.repo;
import in.wmes.domain.AppUser;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
public interface AppUserRepository extends JpaRepository<AppUser,Long>{Optional<AppUser> findByUsername(String username); Optional<AppUser> findByUsernameIgnoreCase(String username); java.util.List<AppUser> findAllByOrderByUsernameAsc(); java.util.List<AppUser> findByActiveTrueAndRoleNotOrderByUsernameAsc(String role); boolean existsByUsernameIgnoreCase(String username);}
