package in.wmes.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name="machine_idle_deletion_audit")
public class MachineIdleDeletionAudit {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false) private Long idleRecordId;
 @Lob @Column(nullable=false) private String recordSnapshot;
 @Column(nullable=false,length=80) private String deletedBy;
 @Column(nullable=false) private LocalDateTime deletedAt;
 protected MachineIdleDeletionAudit(){}
 public MachineIdleDeletionAudit(Long idleRecordId,String recordSnapshot,String deletedBy){this.idleRecordId=idleRecordId;this.recordSnapshot=recordSnapshot;this.deletedBy=deletedBy;this.deletedAt=LocalDateTime.now();}
 public Long getId(){return id;} public Long getIdleRecordId(){return idleRecordId;} public String getRecordSnapshot(){return recordSnapshot;} public String getDeletedBy(){return deletedBy;} public LocalDateTime getDeletedAt(){return deletedAt;}
}
