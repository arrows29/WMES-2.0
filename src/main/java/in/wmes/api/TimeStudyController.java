package in.wmes.api;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.wmes.domain.MasterDataRow;
import in.wmes.domain.TimeStudyStandard;
import in.wmes.repo.MasterDataRowRepository;
import in.wmes.repo.TimeStudyStandardRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/api/time-study")
public class TimeStudyController {
    private static final Map<String, Double> UNIT_FACTOR = Map.of(
        "MM_PER_SECOND", 1d, "CM_PER_SECOND", 10d, "M_PER_SECOND", 1000d,
        "MM_PER_MINUTE", 1d/60d, "CM_PER_MINUTE", 10d/60d, "M_PER_MINUTE", 1000d/60d,
        "PCS_PER_SECOND", 1d, "PCS_PER_MINUTE", 1d/60d, "PCS_PER_HOUR", 1d/3600d);
    private final TimeStudyStandardRepository standards;
    private final MasterDataRowRepository masterData;
    private final ObjectMapper mapper;
    public TimeStudyController(TimeStudyStandardRepository standards, MasterDataRowRepository masterData, ObjectMapper mapper) {
        this.standards = standards; this.masterData = masterData; this.mapper = mapper;
    }
    public record StandardRequest(String articleCode, String partType, String partName, Double rateValue, String rateUnit) {}

    @GetMapping("/options")
    public ResponseEntity<?> options() {
        Map<String, Map<String,Object>> articles = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        try {
            for (MasterDataRow row : masterData.findByCategoryOrderBySourceSheetAscSourceRowAsc("ARTICLE_CUT_PARTS")) {
                Map<String,String> d = mapper.readValue(row.getRowData(), new TypeReference<Map<String,String>>(){});
                String article = Objects.toString(d.get("article"), "").trim(); if (article.isBlank()) continue;
                Map<String,Object> item = articles.computeIfAbsent(article, k -> {
                    Map<String,Object> m = new LinkedHashMap<>(); m.put("articleCode", k); m.put("sfParts", new TreeSet<String>(String.CASE_INSENSITIVE_ORDER)); m.put("cuttingParts", new TreeSet<String>(String.CASE_INSENSITIVE_ORDER)); return m;
                });
                @SuppressWarnings("unchecked") Set<String> sf = (Set<String>) item.get("sfParts");
                @SuppressWarnings("unchecked") Set<String> cp = (Set<String>) item.get("cuttingParts");
                for (int i=1;i<=7;i++) { String part=Objects.toString(d.get("sfPart"+i),"").trim(); if(!part.isBlank())sf.add(part); }
                for (String part : Objects.toString(d.get("cuttingParts"),"").split("[,;/]")) if(!part.isBlank())cp.add(part.trim());
            }
            return ResponseEntity.ok(articles.values());
        } catch (Exception ex) { return ResponseEntity.internalServerError().body(Map.of("error", "Could not read Article / Part master data.")); }
    }
    @GetMapping("/standards")
    public List<Map<String,Object>> list() { return standards.findByActiveTrueOrderByArticleCodeAscPartTypeAscPartNameAsc().stream().map(this::view).toList(); }

    @PostMapping("/standards") @Transactional
    public ResponseEntity<?> create(@RequestBody StandardRequest r, Authentication auth) {
        ResponseEntity<?> error = validate(r, auth); if (error != null) return error;
        if (standards.existsByArticleCodeIgnoreCaseAndPartTypeIgnoreCaseAndPartNameIgnoreCaseAndActiveTrue(r.articleCode().trim(), r.partType().trim(), r.partName().trim()))
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "A Time Study standard already exists for this Article and Part."));
        TimeStudyStandard saved = standards.save(new TimeStudyStandard(r.articleCode(), r.partType(), r.partName(), r.rateValue(), r.rateUnit(), UNIT_FACTOR.get(r.rateUnit())));
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("message", "Time Study standard saved.", "record", view(saved)));
    }
    @PutMapping("/standards/{id}") @Transactional
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody StandardRequest r, Authentication auth) {
        ResponseEntity<?> error = validate(r, auth); if (error != null) return error;
        TimeStudyStandard item = standards.findById(id).orElse(null); if (item == null || !item.isActive()) return ResponseEntity.notFound().build();
        item.update(r.articleCode(), r.partType(), r.partName(), r.rateValue(), r.rateUnit(), UNIT_FACTOR.get(r.rateUnit()));
        standards.save(item); return ResponseEntity.ok(Map.of("message", "Time Study standard updated.", "record", view(item)));
    }
    @DeleteMapping("/standards/{id}") @Transactional
    public ResponseEntity<?> delete(@PathVariable Long id, Authentication auth) {
        if (!admin(auth)) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Only administrators can delete Time Study master standards."));
        TimeStudyStandard item = standards.findById(id).orElse(null); if (item == null) return ResponseEntity.notFound().build();
        item.deactivate(); standards.save(item); return ResponseEntity.ok(Map.of("message", "Time Study standard deactivated."));
    }
    private ResponseEntity<?> validate(StandardRequest r, Authentication auth) {
        if (!admin(auth)) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Only administrators can maintain Time Study master data."));
        if (r == null || blank(r.articleCode()) || blank(r.partName()) || r.rateValue()==null)
            return ResponseEntity.badRequest().body(Map.of("error", "Article, Part and production rate are required."));
        if (!Set.of("SF", "CUTTING").contains(Objects.toString(r.partType(), ""))) return ResponseEntity.badRequest().body(Map.of("error", "Part Type must be SF or CUTTING."));
        if (!Double.isFinite(r.rateValue()) || r.rateValue() <= 0) return ResponseEntity.badRequest().body(Map.of("error", "Production rate must be a finite number greater than zero."));
        if (!UNIT_FACTOR.containsKey(Objects.toString(r.rateUnit(), ""))) return ResponseEntity.badRequest().body(Map.of("error", "Select a supported production-rate unit."));
        if ("CUTTING".equalsIgnoreCase(r.partType()) && !Set.of("PCS_PER_SECOND", "PCS_PER_MINUTE", "PCS_PER_HOUR").contains(r.rateUnit())) return ResponseEntity.badRequest().body(Map.of("error", "Cutting standards must use Pieces per Second, Minute or Hour."));
        if ("SF".equalsIgnoreCase(r.partType()) && r.rateUnit().startsWith("PCS_PER_")) return ResponseEntity.badRequest().body(Map.of("error", "Falzoni standards must use a length-based rate unit."));
        return null;
    }
    private boolean blank(String s){return s==null||s.isBlank();}
    private boolean admin(Authentication a){return a!=null&&a.getAuthorities().stream().anyMatch(x->"ROLE_ADMIN".equals(x.getAuthority()));}
    private Map<String,Object> view(TimeStudyStandard x) {
        double factor=UNIT_FACTOR.getOrDefault(x.getRateUnit(),1d);
        Map<String,Object> m=new LinkedHashMap<>(); m.put("id",x.getId());m.put("articleCode",x.getArticleCode());m.put("partType",x.getPartType());m.put("partName",x.getPartName());
        m.put("standardLengthMm",x.getStandardLengthMm());m.put("standardSeconds",x.getStandardSeconds());m.put("rateMmPerSecond",x.getRateMmPerSecond());m.put("rateUnit",x.getRateUnit());m.put("rateValue",x.getEnteredRateValue()!=null?x.getEnteredRateValue():x.getRateMmPerSecond()/factor);m.put("updatedAt",x.getUpdatedAt());return m;
    }
}
