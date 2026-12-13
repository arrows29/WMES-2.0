package in.wmes.domain;
import jakarta.persistence.*;
import java.time.LocalTime;
@Entity @Table(name="shift_definitions")
public class ShiftDefinition {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false,unique=true,length=60) private String name;
 @Column(nullable=false) private LocalTime startTime;
 @Column(nullable=false) private LocalTime endTime;
 @Column(nullable=false) private boolean active=true;
 protected ShiftDefinition(){}
 public ShiftDefinition(String name,LocalTime startTime,LocalTime endTime){this.name=name.trim();this.startTime=startTime;this.endTime=endTime;}
 public Long getId(){return id;} public String getName(){return name;} public LocalTime getStartTime(){return startTime;} public LocalTime getEndTime(){return endTime;} public boolean isActive(){return active;} public void setActive(boolean active){this.active=active;} public void update(String name,LocalTime start,LocalTime end){this.name=name.trim();this.startTime=start;this.endTime=end;}
}
