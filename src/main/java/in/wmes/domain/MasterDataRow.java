package in.wmes.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name="master_data_rows", indexes={@Index(name="idx_master_category", columnList="category")})
public class MasterDataRow {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false,length=60) private String category;
 @Column(nullable=false,length=160) private String sourceSheet;
 @Column(nullable=false) private Integer sourceRow;
 @Lob @Column(nullable=false) private String rowData;
 private LocalDateTime importedAt;
 public MasterDataRow() {}
 public MasterDataRow(String category,String sourceSheet,Integer sourceRow,String rowData){this.category=category;this.sourceSheet=sourceSheet;this.sourceRow=sourceRow;this.rowData=rowData;this.importedAt=LocalDateTime.now();}
 public void setRowData(String rowData){this.rowData=rowData;} public Long getId(){return id;} public String getCategory(){return category;} public String getSourceSheet(){return sourceSheet;} public Integer getSourceRow(){return sourceRow;} public String getRowData(){return rowData;} public LocalDateTime getImportedAt(){return importedAt;}
}
