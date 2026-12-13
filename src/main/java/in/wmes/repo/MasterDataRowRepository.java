package in.wmes.repo;
import in.wmes.domain.MasterDataRow;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface MasterDataRowRepository extends JpaRepository<MasterDataRow,Long> {
 List<MasterDataRow> findByCategoryOrderBySourceSheetAscSourceRowAsc(String category);
 long countByCategory(String category);
 void deleteByCategory(String category);
}
