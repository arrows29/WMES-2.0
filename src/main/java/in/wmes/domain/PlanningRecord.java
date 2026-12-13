package in.wmes.domain;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "planning_records", indexes = {
        @Index(name = "idx_plan_date", columnList = "planDate"),
        @Index(name = "idx_plan_article", columnList = "articleCode")
})
public class PlanningRecord {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 36) private String batchId;
    @Column(nullable = false, length = 255) private String sourceFile;
    @Column(nullable = false) private LocalDate planDate;
    @Column(nullable = false, length = 30) private String planNo;
    @Column(nullable = false, length = 80) private String slNo;
    @Column(nullable = false, length = 160) private String matNo;
    @Column(nullable = false, length = 160) private String article;
    @Column(nullable = false, length = 180) private String articleCode;
    @Column(nullable = false, length = 8) private String size;
    @Column(length = 40) private String colour;
    @Column(length = 80) private String categoryCode;
    @Column(length = 80) private String pc;
    @Column(length = 200) private String gridSizes;
    @Column(length = 30) private String grid;
    @Column(nullable = false) private LocalDateTime uploadedAt;
    @Column(length = 100) private String uploadedBy;

    public PlanningRecord() {}
    public PlanningRecord(String batchId, String sourceFile, LocalDate planDate, String planNo, String slNo,
                          String matNo, String article, String articleCode, String size, String colour,
                          String categoryCode, String pc, String gridSizes, String grid, String uploadedBy) {
        this.batchId=batchId; this.sourceFile=sourceFile; this.planDate=planDate; this.planNo=planNo;
        this.slNo=slNo; this.matNo=matNo; this.article=article; this.articleCode=articleCode;
        this.size=size; this.colour=colour; this.categoryCode=categoryCode; this.pc=pc;
        this.gridSizes=gridSizes; this.grid=grid; this.uploadedAt=LocalDateTime.now(); this.uploadedBy=uploadedBy;
    }
    public Long getId(){return id;} public String getBatchId(){return batchId;} public String getSourceFile(){return sourceFile;}
    public LocalDate getPlanDate(){return planDate;} public String getPlanNo(){return planNo;} public String getSlNo(){return slNo;}
    public String getMatNo(){return matNo;} public String getArticle(){return article;} public String getArticleCode(){return articleCode;}
    public String getSize(){return size;} public String getColour(){return colour;} public String getCategoryCode(){return categoryCode;}
    public String getPc(){return pc;} public String getGridSizes(){return gridSizes;} public String getGrid(){return grid;}
    public LocalDateTime getUploadedAt(){return uploadedAt;} public String getUploadedBy(){return uploadedBy;}
    public void setGridSizes(String v){this.gridSizes=v;} public void setGrid(String v){this.grid=v;}
}
