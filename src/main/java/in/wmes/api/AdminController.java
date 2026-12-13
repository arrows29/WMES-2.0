package in.wmes.api;

import in.wmes.domain.*;
import in.wmes.repo.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
 private final AppUserRepository users; private final FactoryMachineRepository machines; private final ShiftDefinitionRepository shifts; private final PasswordEncoder encoder;
 public AdminController(AppUserRepository users,FactoryMachineRepository machines,ShiftDefinitionRepository shifts,PasswordEncoder encoder){this.users=users;this.machines=machines;this.shifts=shifts;this.encoder=encoder;}
 public record UserRequest(@NotBlank @Size(max=80) String username,@NotBlank @Size(min=8,max=100) String password,@NotBlank String role,String section){}
 public record MachineRequest(@NotBlank @Size(max=100) String name,String section){}
 public record MachineSectionRequest(@NotBlank String section){}
 private String machineSection(String section){return section==null||section.isBlank()?"FALZONI":section.trim().toUpperCase(Locale.ROOT);}
 public record ShiftRequest(@NotBlank @Size(max=60) String name,@NotNull LocalTime startTime,@NotNull LocalTime endTime){}
 private boolean isAdmin(Authentication auth){return auth!=null&&users.findByUsername(auth.getName()).map(u->"ADMIN".equalsIgnoreCase(u.getRole())&&u.isActive()).orElse(false);}

 private boolean canConfigureConsole(Authentication auth){return isAdmin(auth)||hasConsolePermission(auth,"configure");}
 private boolean canViewConsole(Authentication auth){return isAdmin(auth)||hasConsolePermission(auth,"view")||hasConsolePermission(auth,"configure");}
 private boolean hasConsolePermission(Authentication auth,String action){
  if(auth==null)return false;AppUser u=users.findByUsername(auth.getName()).orElse(null);if(u==null||!u.isActive()||u.getPermissionsJson()==null)return false;
  try{return new com.fasterxml.jackson.databind.ObjectMapper().readTree(u.getPermissionsJson()).path("admin").path(action).asBoolean(false);}catch(Exception ex){return false;}
 }
 private boolean isPermanentUser(AppUser u){return u!=null&&(u.isPermanent()||"wmesadmin".equalsIgnoreCase(u.getUsername()));}
 private ResponseEntity<?> denied(){return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error","Administrator access is required."));}
 @GetMapping("/data") public ResponseEntity<?> data(Authentication auth){if(!canViewConsole(auth))return denied();List<Map<String,Object>> userRows=isAdmin(auth)?users.findAllByOrderByUsernameAsc().stream().map(u->Map.<String,Object>of("id",u.getId(),"username",u.getUsername(),"role",u.getRole(),"section",u.getSection()==null?"":u.getSection(),"active",u.isActive(),"permanent",isPermanentUser(u))).toList():List.of();return ResponseEntity.ok(Map.of("users",userRows,"machines",machines.findAll().stream().map(m->Map.of("id",m.getId(),"name",m.getName(),"section",m.getSection(),"active",m.isActive())).toList(),"shifts",shifts.findAll().stream().map(s->Map.of("id",s.getId(),"name",s.getName(),"startTime",s.getStartTime().toString(),"endTime",s.getEndTime().toString(),"active",s.isActive())).toList()));}
 @PostMapping("/users") public ResponseEntity<?> addUser(@Valid @RequestBody UserRequest r,Authentication auth){if(!isAdmin(auth))return denied();String role=r.role().trim().toUpperCase();if(!Set.of("ADMIN","SUPERVISOR","OPERATOR").contains(role))return ResponseEntity.badRequest().body(Map.of("error","Role must be ADMIN, SUPERVISOR or OPERATOR."));String username=r.username().trim();if("wmesadmin".equalsIgnoreCase(username))return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error","The wmesadmin account is a permanent system administrator."));if(users.existsByUsernameIgnoreCase(username))return ResponseEntity.badRequest().body(Map.of("error","Username already exists."));if("OPERATOR".equals(role)&&(r.section()==null||!Set.of("FALZONI","CUTTING").contains(r.section().trim().toUpperCase())))return ResponseEntity.badRequest().body(Map.of("error","Select Falzoni Section or Cutting Section for an Operator."));AppUser u=new AppUser(username,encoder.encode(r.password()),role);u.setSection("OPERATOR".equals(role)?r.section().trim().toUpperCase():null);u=users.save(u);return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("id",u.getId(),"username",u.getUsername(),"role",u.getRole(),"section",u.getSection()==null?"":u.getSection(),"active",u.isActive(),"permanent",isPermanentUser(u)));}
 @PostMapping("/users/{id}/active") public ResponseEntity<?> userActive(@PathVariable Long id,@RequestBody Map<String,Boolean> body,Authentication auth){if(!isAdmin(auth))return denied();AppUser u=users.findById(id).orElse(null);if(u==null)return ResponseEntity.notFound().build();if(isPermanentUser(u)&&Boolean.FALSE.equals(body.get("active")))return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error","The permanent administrator account (wmesadmin) cannot be deactivated."));if(u.getUsername().equals(auth.getName())&&Boolean.FALSE.equals(body.get("active")))return ResponseEntity.badRequest().body(Map.of("error","You cannot deactivate your own administrator account."));u.setActive(Boolean.TRUE.equals(body.get("active")));users.save(u);return ResponseEntity.ok(Map.of("id",u.getId(),"active",u.isActive()));}
 @PostMapping("/machines") public ResponseEntity<?> addMachine(@Valid @RequestBody MachineRequest r,Authentication auth){if(!canConfigureConsole(auth))return denied();String name=r.name().trim();if(machines.existsByNameIgnoreCase(name))return ResponseEntity.badRequest().body(Map.of("error","Machine already exists."));String section=machineSection(r.section());if(!Set.of("FALZONI","CUTTING").contains(section))return ResponseEntity.badRequest().body(Map.of("error","Select Falzoni Section or Cutting Section."));FactoryMachine m=new FactoryMachine(name);m.setSection(section);m=machines.save(m);return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("id",m.getId(),"name",m.getName(),"section",m.getSection(),"active",m.isActive()));}
 @PutMapping("/machines/{id}/section") public ResponseEntity<?> machineSectionUpdate(@PathVariable Long id,@Valid @RequestBody MachineSectionRequest r,Authentication auth){if(!canConfigureConsole(auth))return denied();FactoryMachine m=machines.findById(id).orElse(null);if(m==null)return ResponseEntity.notFound().build();String section=machineSection(r.section());if(!Set.of("FALZONI","CUTTING").contains(section))return ResponseEntity.badRequest().body(Map.of("error","Invalid machine section."));m.setSection(section);machines.save(m);return ResponseEntity.ok(Map.of("id",m.getId(),"section",m.getSection()));}
 @PostMapping("/machines/{id}/active") public ResponseEntity<?> machineActive(@PathVariable Long id,@RequestBody Map<String,Boolean> body,Authentication auth){if(!canConfigureConsole(auth))return denied();FactoryMachine m=machines.findById(id).orElse(null);if(m==null)return ResponseEntity.notFound().build();m.setActive(Boolean.TRUE.equals(body.get("active")));machines.save(m);return ResponseEntity.ok(Map.of("id",m.getId(),"active",m.isActive()));}
 @PostMapping("/shifts") public ResponseEntity<?> addShift(@Valid @RequestBody ShiftRequest r,Authentication auth){if(!canConfigureConsole(auth))return denied();if(r.startTime().equals(r.endTime()))return ResponseEntity.badRequest().body(Map.of("error","Shift start and end times cannot be identical."));String name=r.name().trim();if(shifts.existsByNameIgnoreCase(name))return ResponseEntity.badRequest().body(Map.of("error","Shift name already exists."));ShiftDefinition s=shifts.save(new ShiftDefinition(name,r.startTime(),r.endTime()));return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("id",s.getId(),"name",s.getName()));}
 @PutMapping("/shifts/{id}") public ResponseEntity<?> updateShift(@PathVariable Long id,@Valid @RequestBody ShiftRequest r,Authentication auth){if(!canConfigureConsole(auth))return denied();ShiftDefinition s=shifts.findById(id).orElse(null);if(s==null)return ResponseEntity.notFound().build();if(r.startTime().equals(r.endTime()))return ResponseEntity.badRequest().body(Map.of("error","Shift start and end times cannot be identical."));s.update(r.name(),r.startTime(),r.endTime());shifts.save(s);return ResponseEntity.ok(Map.of("id",s.getId(),"name",s.getName()));}
 @PostMapping("/shifts/{id}/active") public ResponseEntity<?> shiftActive(@PathVariable Long id,@RequestBody Map<String,Boolean> body,Authentication auth){if(!canConfigureConsole(auth))return denied();ShiftDefinition s=shifts.findById(id).orElse(null);if(s==null)return ResponseEntity.notFound().build();s.setActive(Boolean.TRUE.equals(body.get("active")));shifts.save(s);return ResponseEntity.ok(Map.of("id",s.getId(),"active",s.isActive()));}
 @DeleteMapping("/users/{id}") public ResponseEntity<?> deleteUser(@PathVariable Long id,Authentication auth){if(!isAdmin(auth))return denied();AppUser u=users.findById(id).orElse(null);if(u==null)return ResponseEntity.notFound().build();if(isPermanentUser(u))return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error","The permanent administrator account (wmesadmin) cannot be deleted."));if(u.getUsername().equals(auth.getName()))return ResponseEntity.badRequest().body(Map.of("error","You cannot delete your own administrator account."));users.delete(u);return ResponseEntity.ok(Map.of("message","User deleted."));}
 @DeleteMapping("/machines/{id}") public ResponseEntity<?> deleteMachine(@PathVariable Long id,Authentication auth){if(!canConfigureConsole(auth))return denied();FactoryMachine m=machines.findById(id).orElse(null);if(m==null)return ResponseEntity.notFound().build();machines.delete(m);return ResponseEntity.ok(Map.of("message","Machine deleted from Admin Console. Historical production and idle records are retained."));}
 @DeleteMapping("/shifts/{id}") public ResponseEntity<?> deleteShift(@PathVariable Long id,Authentication auth){if(!canConfigureConsole(auth))return denied();ShiftDefinition s=shifts.findById(id).orElse(null);if(s==null)return ResponseEntity.notFound().build();shifts.delete(s);return ResponseEntity.ok(Map.of("message","Shift deleted."));}

 @GetMapping("/users/{id}/permissions")
 public ResponseEntity<?> getUserPermissions(@PathVariable Long id,Authentication auth){
  if(!isAdmin(auth))return denied();
  AppUser u=users.findById(id).orElse(null);if(u==null)return ResponseEntity.notFound().build();
  return ResponseEntity.ok(Map.of("permissions",u.getPermissionsJson()==null?"{}":u.getPermissionsJson()));
 }
 @PutMapping("/users/{id}/permissions")
 public ResponseEntity<?> saveUserPermissions(@PathVariable Long id,@RequestBody Map<String,Object> body,Authentication auth){
  if(!isAdmin(auth))return denied();
  AppUser u=users.findById(id).orElse(null);if(u==null)return ResponseEntity.notFound().build();
  if(isPermanentUser(u))return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error","The permanent administrator account (wmesadmin) cannot be edited."));
  Object value=body.get("permissions");if(!(value instanceof Map<?,?>))return ResponseEntity.badRequest().body(Map.of("error","A permissions object is required."));
  try{
   com.fasterxml.jackson.databind.ObjectMapper mapper=new com.fasterxml.jackson.databind.ObjectMapper();
   String json=mapper.writeValueAsString(value);if(json.length()>50000)return ResponseEntity.badRequest().body(Map.of("error","Permission configuration is too large."));
   u.setPermissionsJson(json);users.save(u);return ResponseEntity.ok(Map.of("message","Permissions saved.","permissions",json));
  }catch(Exception ex){return ResponseEntity.badRequest().body(Map.of("error","Invalid permission configuration."));}
 }
 private boolean canAccessOperationalOptions(Authentication auth){
  if(isAdmin(auth))return true;
  if(auth==null)return false;
  AppUser u=users.findByUsername(auth.getName()).orElse(null);
  if(u==null||!u.isActive()||u.getPermissionsJson()==null||u.getPermissionsJson().isBlank())return false;
  try{
   var root=new com.fasterxml.jackson.databind.ObjectMapper().readTree(u.getPermissionsJson());
   for(String m:List.of("sf","cutting","idle","running","machines","admin")){
    if(root.path(m).path("view").asBoolean(false)||root.path(m).path("add").asBoolean(false)||root.path(m).path("configure").asBoolean(false))return true;
   }
   return false;
  }catch(Exception ex){return false;}
 }
 @GetMapping("/idle-entry-options") public ResponseEntity<?> idleEntryOptions(@RequestParam(required=false) String section,Authentication auth){
  if(!canAccessOperationalOptions(auth))return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error","You do not have permission to view operational options."));
  LocalDateTime now=LocalDateTime.now(ZoneId.of("Asia/Kolkata"));
  // A100: expose every active configured shift. Production assignment is resolved
  // against the actual startAt timestamp, never the planning date.
  List<Map<String,Object>> activeShifts=new ArrayList<>();
  LocalDate anchorDate=now.toLocalDate();
  String currentShiftName=null;
  for(ShiftDefinition s:shifts.findByActiveTrueOrderByStartTimeAsc()){
   LocalDateTime start=anchorDate.atTime(s.getStartTime()),end=anchorDate.atTime(s.getEndTime());
   if(!s.getEndTime().isAfter(s.getStartTime()))end=end.plusDays(1);
   LocalDateTime windowStart=start,windowEnd=end;
   // For an overnight shift, the current after-midnight window belongs to yesterday's shift date.
   if(now.isBefore(windowStart)){windowStart=windowStart.minusDays(1);windowEnd=windowEnd.minusDays(1);}
   boolean isCurrent=!now.isBefore(windowStart)&&now.isBefore(windowEnd);
   if(isCurrent)currentShiftName=s.getName();
   activeShifts.add(Map.of("name",s.getName(),"shiftDate",windowStart.toLocalDate().toString(),"startAt",windowStart.toString(),"endAt",windowEnd.toString(),"startTime",s.getStartTime().toString(),"endTime",s.getEndTime().toString(),"isCurrent",isCurrent));
  }
  List<Map<String,Object>> machineList=machines.findByActiveTrueOrderByNameAsc().stream().filter(m->section==null||section.isBlank()||section.equalsIgnoreCase(m.getSection())).map(m->Map.<String,Object>of("id",m.getId(),"name",m.getName(),"section",m.getSection())).toList();
  List<Map<String,Object>> operatorList=users.findByActiveTrueAndRoleNotOrderByUsernameAsc("ADMIN").stream().filter(u->!"OPERATOR".equalsIgnoreCase(u.getRole())||section==null||section.isBlank()||section.equalsIgnoreCase(u.getSection())).map(u->Map.<String,Object>of("id",u.getId(),"username",u.getUsername(),"role",u.getRole())).toList();
  return ResponseEntity.ok(Map.of("machines",machineList,"operators",operatorList,"matchedShifts",activeShifts,"currentShift",currentShiftName==null?"":currentShiftName,"serverTime",now.toString()));
 }
}
