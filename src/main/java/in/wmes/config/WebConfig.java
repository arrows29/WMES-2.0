package in.wmes.config;
import in.wmes.security.ModulePermissionInterceptor;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.*;
@Configuration public class WebConfig implements WebMvcConfigurer {
 private final ModulePermissionInterceptor permissions;
 public WebConfig(ModulePermissionInterceptor permissions){this.permissions=permissions;}
 @Override public void addViewControllers(ViewControllerRegistry registry){registry.addViewController("/login").setViewName("login");}
 @Override public void addInterceptors(InterceptorRegistry registry){registry.addInterceptor(permissions).addPathPatterns("/api/**");}
}
