package in.wmes.domain;
import jakarta.persistence.*;
@Entity @Table(name="size_compatibility", uniqueConstraints=@UniqueConstraint(columnNames={"sourceSizeSide","targetSizeSide"}))
public class SizeCompatibility {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false,length=12) private String sourceSizeSide;
 @Column(nullable=false,length=12) private String targetSizeSide;
 @Column(nullable=false) private double conversionRatio;
 @Column(nullable=false) private boolean active=true;
 protected SizeCompatibility(){}
 public SizeCompatibility(String source,String target,double ratio){sourceSizeSide=source;targetSizeSide=target;conversionRatio=ratio;active=true;}
 public Long getId(){return id;} public String getSourceSizeSide(){return sourceSizeSide;} public String getTargetSizeSide(){return targetSizeSide;} public double getConversionRatio(){return conversionRatio;} public boolean isActive(){return active;} public void setActive(boolean v){active=v;}
}
