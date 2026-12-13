package in.wmes.domain;
import jakarta.persistence.*; import java.time.LocalDateTime; import java.time.LocalDate;
@Entity @Table(name="excess_stock")
public class ExcessStock {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false,length=180) private String articleCode;
 @Column(nullable=false,length=160) private String cuttingPart;
 @Column(nullable=false,length=12) private String sizeSide;
 @Column(nullable=false) private double generatedQuantity;
 @Column(nullable=false) private double availableQuantity;
 @Column(nullable=false) private LocalDateTime createdAt=LocalDateTime.now();
 @Column(length=24) private String status="AVAILABLE"; @Column(length=36) private String sourceRunKey;
 @Column private LocalDate planDate; @Column(length=30) private String planNo; @Column(length=80) private String slNo;
 protected ExcessStock(){}
 public ExcessStock(String article,String cp,String size,double qty){this(article,cp,size,qty,null);}
 public ExcessStock(String article,String cp,String size,double qty,String source){this(article,cp,size,qty,source,null,null,null);}
 public ExcessStock(String article,String cp,String size,double qty,String source,LocalDate date,String plan,String sl){articleCode=article;cuttingPart=cp;sizeSide=size;generatedQuantity=qty;availableQuantity=qty;sourceRunKey=source;planDate=date;planNo=plan;slNo=sl;}
 public Long getId(){return id;} public String getArticleCode(){return articleCode;} public String getCuttingPart(){return cuttingPart;} public String getSizeSide(){return sizeSide;} public double getGeneratedQuantity(){return generatedQuantity;} public double getAvailableQuantity(){return availableQuantity;} public LocalDateTime getCreatedAt(){return createdAt;} public String getStatus(){return status;} public String getSourceRunKey(){return sourceRunKey;} public LocalDate getPlanDate(){return planDate;} public String getPlanNo(){return planNo;} public String getSlNo(){return slNo;} public void setPlanMetadata(LocalDate date,String plan,String sl){this.planDate=date;this.planNo=plan;this.slNo=sl;}
 public void markDeleted(){this.status="DELETED";this.availableQuantity=0;}
 public void allocate(double qty){if(qty<=0||qty>availableQuantity+0.000001)throw new IllegalArgumentException("Allocation exceeds available excess quantity.");availableQuantity-=qty;status=availableQuantity<=0.000001?"FULLY_USED":"PARTIALLY_USED";}
}
