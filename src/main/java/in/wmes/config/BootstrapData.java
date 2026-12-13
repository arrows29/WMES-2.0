package in.wmes.config;
import in.wmes.domain.AppUser;
import in.wmes.repo.AppUserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;
@Configuration
public class BootstrapData {
 @Bean CommandLineRunner createBootstrapAdmin(AppUserRepository users,PasswordEncoder encoder,
  @Value("${WMES_BOOTSTRAP_USERNAME:}") String username,@Value("${WMES_BOOTSTRAP_PASSWORD:}") String password){
  return args->{
   AppUser permanentAdmin=users.findByUsernameIgnoreCase("wmesadmin").orElse(null);
   if(permanentAdmin!=null){
    boolean changed=false;
    if(!"ADMIN".equalsIgnoreCase(permanentAdmin.getRole())){permanentAdmin.setRole("ADMIN");changed=true;}
    if(!permanentAdmin.isActive()){permanentAdmin.setActive(true);changed=true;}
    if(permanentAdmin.getSection()!=null){permanentAdmin.setSection(null);changed=true;}
    if(!permanentAdmin.isPermanent()){permanentAdmin.setPermanent(true);changed=true;}
    if(changed)users.save(permanentAdmin);
   }else if(!password.isBlank()){
    AppUser admin=new AppUser("wmesadmin",encoder.encode(password),"ADMIN");
    admin.setPermanent(true);
    users.save(admin);
    System.out.println("WMES: permanent administrator 'wmesadmin' created from environment configuration.");
   }else if(users.count()==0){
    System.out.println("WMES: no user exists yet. Set WMES_BOOTSTRAP_PASSWORD before first startup.");
   }
   if(!username.isBlank()&&!password.isBlank()&&!"wmesadmin".equalsIgnoreCase(username.trim())&&!users.existsByUsernameIgnoreCase(username.trim())){
    users.save(new AppUser(username.trim(),encoder.encode(password),"ADMIN"));
    System.out.println("WMES: bootstrap administrator created from environment configuration.");
   }
  };
 }
}
