package in.wmes.api;
import java.util.Map;import org.springframework.security.web.csrf.CsrfToken;import org.springframework.web.bind.annotation.*;
@RestController public class CsrfController {
 @GetMapping("/api/csrf") public Map<String,String> csrf(CsrfToken token){return Map.of("headerName",token.getHeaderName(),"token",token.getToken());}
}
