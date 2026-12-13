package in.wmes.security;

import com.fasterxml.jackson.databind.*;
import in.wmes.repo.AppUserRepository;
import jakarta.servlet.http.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
public class ModulePermissionInterceptor implements HandlerInterceptor {
 private final AppUserRepository users; private final ObjectMapper mapper=new ObjectMapper();
 public ModulePermissionInterceptor(AppUserRepository users){this.users=users;}
 @Override public boolean preHandle(HttpServletRequest req,HttpServletResponse res,Object handler)throws Exception{
  String path=req.getRequestURI(); if(!path.startsWith("/api/")||path.startsWith("/api/me")||path.startsWith("/api/health")||path.startsWith("/api/csrf")||path.startsWith("/api/admin"))return true;
  Authentication auth=org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
  if(auth==null||!auth.isAuthenticated())return true;
  var opt=users.findByUsername(auth.getName());if(opt.isEmpty())return true;var user=opt.get();
  if("ADMIN".equalsIgnoreCase(user.getRole()))return true;
  String raw=user.getPermissionsJson();
  JsonNode root=(raw==null||raw.isBlank())?mapper.createObjectNode():mapper.readTree(raw);
  String action=action(req.getMethod(),path);
  if(hasModulePermission(root,path,req.getMethod(),action))return true;
  res.setStatus(HttpStatus.FORBIDDEN.value());res.setContentType("application/json");res.getWriter().write("{\"error\":\"You do not have permission to perform this action. Contact your administrator.\"}");return false;
 }
 private boolean hasModulePermission(JsonNode root,String p,String method,String action){
  if(p.startsWith("/api/dashboard"))return true;
  boolean isGet="GET".equalsIgnoreCase(method)||"HEAD".equalsIgnoreCase(method);
  if(p.startsWith("/api/planning")){
   if(isGet&&p.startsWith("/api/planning/falzoni"))return allow(root,"planning",action)||allow(root,"sf","view");
   if(isGet&&p.startsWith("/api/planning/cutting"))return allow(root,"planning",action)||allow(root,"cutting","view");
   if(isGet&&(p.startsWith("/api/planning/dates")||p.startsWith("/api/planning/articles")))return allow(root,"planning",action)||allow(root,"sf","view")||allow(root,"cutting","view")||allow(root,"reports","view");
   return allow(root,"planning",action);
  }
  if(p.startsWith("/api/master-data")){
   if(isGet&&(p.startsWith("/api/master-data/article-images")||p.startsWith("/api/master-data/articles/unique-sf-parts")))return allow(root,"master",action)||allow(root,"sf","view")||allow(root,"cutting","view");
   return allow(root,"master",action);
  }
  if(p.startsWith("/api/time-study"))return allow(root,"time",action);
  if(p.startsWith("/api/incentives"))return false;
  if(p.startsWith("/api/reports")){
   if(isGet&&p.startsWith("/api/reports/shortage-flags"))return allow(root,"reports",action)||allow(root,"sf","view")||allow(root,"cutting","view")||allow(root,"running","view");
   return allow(root,"reports",action);
  }
  if(p.startsWith("/api/machine-availability")){
   if(isGet&&(p.startsWith("/api/machine-availability/my-machines")||p.startsWith("/api/machine-availability/operator-at")))return allow(root,"machines",action)||allow(root,"sf","view")||allow(root,"cutting","view");
   return allow(root,"machines",action);
  }
  if(p.startsWith("/api/falzoni/idle"))return allow(root,"idle",action);
  if(p.startsWith("/api/monitoring"))return allow(root,"running",action);
  if(p.startsWith("/api/shortage-excess")){
   if(p.contains("/shortages")){
    if(isGet)return allow(root,"shortages",action)||allow(root,"inventory","view")||allow(root,"sf","view")||allow(root,"cutting","view");
    return allow(root,"shortages",action);
   }
   return allow(root,"inventory",action);
  }
  if(p.startsWith("/api/sf")){
   String lower=p.toLowerCase(Locale.ROOT);
   if(lower.contains("cutting"))return allow(root,"cutting",action);
   if(p.equals("/api/sf/runs")||p.startsWith("/api/sf/runs/")){
    if(isGet)return allow(root,"sf",action)||allow(root,"cutting","view")||allow(root,"running","view");
    return allow(root,"sf",action)||allow(root,"cutting",action)||("POST".equalsIgnoreCase(method)&&allow(root,"running",action));
   }
   if(p.startsWith("/api/sf/production-export"))return allow(root,"sf",action)||allow(root,"cutting",action);
   return allow(root,"sf",action);
  }
  return false;
 }
 private boolean allow(JsonNode root,String module,String action){return root.path(module).path(action).asBoolean(false);}
 private String action(String method,String path){
  String p=path.toLowerCase(Locale.ROOT);
  if(p.endsWith("/activate"))return "activate";if(p.endsWith("/deactivate"))return "activate";
  if(p.contains("/calculate")||p.contains("/recalculate"))return "recalculate";
  return switch(method){case "GET","HEAD"->"view";case "POST"->"add";case "PUT","PATCH"->"edit";case "DELETE"->"delete";default->"view";};
 }
}
