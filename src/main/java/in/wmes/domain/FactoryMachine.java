package in.wmes.domain;
import jakarta.persistence.*;
@Entity @Table(name="factory_machines")
public class FactoryMachine {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false,unique=true,length=100) private String name;
 @Column(nullable=false) private boolean active=true;
 @Column(length=20) private String section="FALZONI";
 protected FactoryMachine(){}
 public FactoryMachine(String name){this.name=name.trim();}
 public Long getId(){return id;} public String getName(){return name;} public boolean isActive(){return active;} public void setActive(boolean active){this.active=active;}
 public String getSection(){return section==null||section.isBlank()?"FALZONI":section;} public void setSection(String section){this.section=section==null||section.isBlank()?"FALZONI":section.trim().toUpperCase(java.util.Locale.ROOT);}
}
