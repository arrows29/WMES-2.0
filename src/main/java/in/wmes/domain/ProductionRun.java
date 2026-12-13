package in.wmes.domain;
import jakarta.persistence.*;
import java.time.LocalDateTime;
@Entity @Table(name="production_runs", indexes={@Index(name="idx_run_status",columnList="status"),@Index(name="idx_run_sfkey",columnList="sfKey")})
public class ProductionRun {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false,unique=true,length=100) private String sfKey;
 @Column(nullable=false,length=80) private String articleCode;
 @Column(nullable=false,length=120) private String componentName;
 @Column(nullable=false,length=60) private String machine;
 @Column(nullable=false,length=100) private String operatorName;
 @Column(length=100) private String secondOperator;
 @Column(nullable=false,length=30) private String shift;
 @Column(nullable=false,length=24) private String status;
 @Column(nullable=false) private LocalDateTime startAt;
 private LocalDateTime endAt;
 private Integer quantity;
 private Double totalLength;
 private Double plannedLengthMeters;
 private Integer plannedQuantity;
 @Column(length=36) private String sharedSessionId;
 @Column(length=160) private String applicationName;
 @Column(length=80) private String folderSize;
 @Column(length=1000) private String remarks;
 @Column(nullable=false,length=80) private String startedBy;
 private String completedBy;
 @Column(length=100) private String completionOperatorName;
 @Column(name="completion_shift_name",length=30) private String completionShiftName;
 @Lob @Column(name="quantity_breakdown_json") private String quantityBreakdownJson;
 protected ProductionRun(){}
 public ProductionRun(String sfKey,String articleCode,String componentName,String machine,String operatorName,String secondOperator,String shift,LocalDateTime startAt,String startedBy){
  this.sfKey=sfKey;this.articleCode=articleCode;this.componentName=componentName;this.machine=machine;this.operatorName=operatorName;this.secondOperator=secondOperator;this.shift=shift;this.startAt=startAt;this.startedBy=startedBy;this.status="IN_PROGRESS";
 }
 public void setPlannedLengthMeters(Double value){this.plannedLengthMeters=value;}
 public Double getPlannedLengthMeters(){return plannedLengthMeters;}
 public Integer getPlannedQuantity(){return plannedQuantity;} public void setPlannedQuantity(Integer value){this.plannedQuantity=value;}
 public void complete(LocalDateTime endAt,Integer quantity,Double totalLength,String remarks,String completionOperatorName,String quantityBreakdownJson,String user){
  if(!"IN_PROGRESS".equals(status)) throw new IllegalStateException("Only an in-progress entry can be completed.");
  if(endAt.isBefore(startAt)) throw new IllegalArgumentException("End time cannot be before start time.");
  if(quantity!=null&&quantity<0) throw new IllegalArgumentException("Quantity must be zero or greater.");
  if(quantity==null && totalLength==null) throw new IllegalArgumentException("A completed quantity or total length is required.");
  this.endAt=endAt;this.quantity=quantity;this.totalLength=totalLength;this.remarks=remarks;this.completionOperatorName=completionOperatorName;this.quantityBreakdownJson=quantityBreakdownJson;this.completedBy=user;this.status="COMPLETED";
 }
 public String getSharedSessionId(){return sharedSessionId;} public void setSharedSessionId(String v){this.sharedSessionId=v;} public String getApplicationName(){return applicationName;} public void setApplicationName(String v){this.applicationName=v;} public String getFolderSize(){return folderSize;} public void setFolderSize(String v){this.folderSize=v;}
 public Long getId(){return id;} public String getSfKey(){return sfKey;} public String getArticleCode(){return articleCode;}
 public String getComponentName(){return componentName;} public String getMachine(){return machine;} public String getOperatorName(){return operatorName;}
 public String getSecondOperator(){return secondOperator;} public String getShift(){return shift;} public String getStatus(){return status;}
 public LocalDateTime getStartAt(){return startAt;} public LocalDateTime getEndAt(){return endAt;} public Integer getQuantity(){return quantity;}
 public Double getTotalLength(){return totalLength;} public String getRemarks(){return remarks;} public String getStartedBy(){return startedBy;} public String getCompletedBy(){return completedBy;} public String getCompletionOperatorName(){return completionOperatorName;} public String getCompletionShiftName(){return completionShiftName;} public void setCompletionShiftName(String value){this.completionShiftName=value;} public String getQuantityBreakdownJson(){return quantityBreakdownJson;}
}
