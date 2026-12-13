package in.wmes.domain;
import jakarta.persistence.*; import java.time.LocalDateTime; import java.time.LocalDate; import java.time.ZoneId;
@Entity @Table(name="shortage_records")
public class ShortageRecord {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false,length=180) private String articleCode;
 @Column(nullable=false,length=160) private String cuttingPart;
 @Column(nullable=false,length=12) private String sizeSide;
 @Column(nullable=false) private double originalShortage;
 @Column(nullable=false) private double remainingShortage;
 @Column(nullable=false,length=30) private String status="PENDING";
 @Column(nullable=false) private LocalDateTime createdAt=LocalDateTime.now();
 @Column(length=36) private String sourceRunKey;
 @Column private LocalDate planDate; @Column(length=30) private String planNo; @Column(length=80) private String slNo;
 @PrePersist protected void ensureCreatedAt(){if(createdAt==null)createdAt=LocalDateTime.now(ZoneId.of("Asia/Kolkata"));}
 protected ShortageRecord(){}
 public ShortageRecord(String article,String cp,String size,double qty,String source){this(article,cp,size,qty,source,null,null,null);}
 public ShortageRecord(String article,String cp,String size,double qty,String source,LocalDate date,String plan,String sl){createdAt=LocalDateTime.now(ZoneId.of("Asia/Kolkata"));articleCode=article;cuttingPart=cp;sizeSide=size;originalShortage=qty;remainingShortage=qty;sourceRunKey=source;planDate=date;planNo=plan;slNo=sl;}
 public Long getId(){return id;} public String getArticleCode(){return articleCode;} public String getCuttingPart(){return cuttingPart;} public String getSizeSide(){return sizeSide;} public double getOriginalShortage(){return originalShortage;} public double getRemainingShortage(){return remainingShortage;} public String getStatus(){return status;} public LocalDateTime getCreatedAt(){return createdAt;} public String getSourceRunKey(){return sourceRunKey;} public LocalDate getPlanDate(){return planDate;} public String getPlanNo(){return planNo;} public String getSlNo(){return slNo;} public void setPlanMetadata(LocalDate date,String plan,String sl){this.planDate=date;this.planNo=plan;this.slNo=sl;}
 public void reduce(double qty){if(qty<=0||qty>remainingShortage+0.000001)throw new IllegalArgumentException("Invalid shortage allocation.");remainingShortage-=qty;if(remainingShortage<=0.000001){remainingShortage=0;status="RESOLVED";}else status="PENDING";}
 public void markFalzoniStarted(){if(!"PENDING".equals(status)&&!"AWAITING_FALZONI".equals(status)&&!"IN_SUPPLEMENTARY_FALZONI".equals(status))throw new IllegalStateException("This shortage is not ready for supplementary Falzoni production.");status="IN_SUPPLEMENTARY_FALZONI";}
 public void markFalzoniCompleted(){if(!"IN_SUPPLEMENTARY_FALZONI".equals(status)&&!"AWAITING_CUTTING".equals(status))throw new IllegalStateException("Supplementary Falzoni production must be started first.");status="AWAITING_CUTTING";}
 public void resolve(double qty){if(!"AWAITING_CUTTING".equals(status))throw new IllegalStateException("Supplementary Falzoni production must be completed before supplementary cutting.");if(qty<=0)throw new IllegalArgumentException("Supplementary cutting quantity must be greater than zero.");remainingShortage=Math.max(0,remainingShortage-qty);status="RESOLVED";}
 public void restoreAllocatedQuantity(double qty){if(qty<=0)return;remainingShortage=Math.min(originalShortage,remainingShortage+qty);status=remainingShortage<=0.000001?"RESOLVED":"PENDING";}
 public void markDeleted(){status="DELETED";}
 public void closeForNextCycle(){remainingShortage=0;status="RESOLVED";}
}
