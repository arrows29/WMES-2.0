package in.wmes.domain;
import jakarta.persistence.*;
@Entity @Table(name="app_users")
public class AppUser {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(nullable=false,unique=true,length=80) private String username;
 @Column(nullable=false) private String passwordHash;
 @Column(nullable=false,length=30) private String role;
 @Column(length=20) private String section;
 @Column(nullable=false) private boolean active=true;
 private Boolean permanent=false;
 @Lob @Column(name="permissions_json") private String permissionsJson;
 protected AppUser(){}
 public AppUser(String username,String passwordHash,String role){this.username=username;this.passwordHash=passwordHash;this.role=role;}
 public Long getId(){return id;} public String getUsername(){return username;} public String getPasswordHash(){return passwordHash;}
 public String getRole(){return role;} public void setRole(String role){this.role=role;} public String getSection(){return section;} public void setSection(String section){this.section=section;} public String getPermissionsJson(){return permissionsJson;} public void setPermissionsJson(String permissionsJson){this.permissionsJson=permissionsJson;} public boolean isActive(){return active;} public void setActive(boolean active){this.active=active;}
 public boolean isPermanent(){return Boolean.TRUE.equals(permanent)||"wmesadmin".equalsIgnoreCase(username);}
 public void setPermanent(boolean permanent){this.permanent=permanent;}
}
