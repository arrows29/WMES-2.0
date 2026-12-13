package in.wmes.api;
import in.wmes.repo.AppUserRepository;
import java.util.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
@RestController public class MeController {
 private final AppUserRepository users;
 public MeController(AppUserRepository users){this.users=users;}
 @GetMapping("/api/me") public Map<String,Object> me(Authentication auth){
  var user=users.findByUsername(auth.getName()).orElseThrow();
  boolean admin="ADMIN".equalsIgnoreCase(user.getRole());
  return Map.of("username",auth.getName(),"admin",admin,"role",user.getRole(),"section",user.getSection()==null?"":user.getSection(),"permissions",user.getPermissionsJson()==null?"{}":user.getPermissionsJson());
 }
}
