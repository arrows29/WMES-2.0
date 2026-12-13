package in.wmes.domain;
import jakarta.persistence.*;
import java.time.LocalDate;
@Entity @Table(name="machine_shift_availability", uniqueConstraints=@UniqueConstraint(name="uk_machine_shift_day",columnNames={"machine_id","availability_date","shift_name"}))
public class MachineShiftAvailability {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(name="machine_id",nullable=false) private Long machineId;
 @Column(nullable=false,length=100) private String machineName;
 @Column(name="availability_date",nullable=false) private LocalDate availabilityDate;
 @Column(name="shift_name",nullable=false,length=60) private String shiftName;
 @Column(nullable=false,length=20) private String availability="AVAILABLE";
 @Column(nullable=false) private boolean scheduled=false;
 @Column(length=500) private String remarks;
 @Column(name="operator_name",length=100) private String operatorName;
 protected MachineShiftAvailability(){}
 public MachineShiftAvailability(Long machineId,String machineName,LocalDate date,String shift){this.machineId=machineId;this.machineName=machineName;this.availabilityDate=date;this.shiftName=shift;}
 public void update(String availability,boolean scheduled,String remarks,String operatorName){this.availability=availability;this.scheduled=scheduled;this.remarks=remarks;this.operatorName=operatorName;}
 public Long getId(){return id;} public Long getMachineId(){return machineId;} public String getMachineName(){return machineName;} public LocalDate getAvailabilityDate(){return availabilityDate;} public String getShiftName(){return shiftName;} public String getAvailability(){return availability;} public boolean isScheduled(){return scheduled;} public String getRemarks(){return remarks;} public String getOperatorName(){return operatorName;}
}
