package in.wmes.api;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.wmes.domain.MasterDataRow;
import in.wmes.repo.MasterDataRowRepository;
import jakarta.transaction.Transactional;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/master-data")
public class MasterDataController {
    private static final String CATEGORY = "ARTICLE_CUT_PARTS";
    private static final String SHEET = "ARTICLE + CUT PARTS";
    private static final List<String> SF_FIELDS = List.of(
            "sfPart1", "sfPart2", "sfPart3", "sfPart4", "sfPart5", "sfPart6", "sfPart7");
    private static final List<String> LENGTH_FIELDS = buildLengthFields();
    private static List<String> buildLengthFields() {
        List<String> fields = new ArrayList<>();
        for (int size = 1; size <= 13; size++) {
            String n = String.format(Locale.ROOT, "%02d", size);
            fields.add("length" + n + "L"); fields.add("length" + n + "R");
        }
        return fields;
    }

    private final MasterDataRowRepository repo;
    private final ObjectMapper mapper;

    public MasterDataController(MasterDataRowRepository repo, ObjectMapper mapper) {
        this.repo = repo;
        this.mapper = mapper;
    }

    @GetMapping
    public Map<String, Object> summary() {
        return Map.of("ARTICLE_CUT_PARTS", repo.countByCategory(CATEGORY), "total", repo.count());
    }

    @GetMapping("/article-images")
    public List<Map<String, String>> articleImages() throws Exception {
        List<Map<String, String>> result = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (MasterDataRow row : repo.findByCategoryOrderBySourceSheetAscSourceRowAsc(CATEGORY)) {
            Map<String, String> data = mapper.readValue(row.getRowData(), new TypeReference<Map<String, String>>() {});
            String article = clean(data.get("article"));
            String image = clean(data.get("articleImage"));
            if (!article.isBlank() && !image.isBlank() && seen.add(article.toUpperCase(Locale.ROOT))) {
                result.add(Map.of("article", article, "image", image));
            }
        }
        return result;
    }

    @GetMapping("/rows/ARTICLE_CUT_PARTS")
    public List<Map<String, Object>> rows() throws Exception {
        List<Map<String, Object>> result = new ArrayList<>();
        for (MasterDataRow row : repo.findByCategoryOrderBySourceSheetAscSourceRowAsc(CATEGORY)) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", row.getId());
            item.put("data", mapper.readValue(row.getRowData(), new TypeReference<Map<String, String>>() {}));
            result.add(item);
        }
        return result;
    }

    /**
     * Returns SF Parts grouped by Article. Repeated SF Part values are removed
     * within the same Article only; the same value may still appear for another Article.
     * Cutting-part associations are retained in the response.
     */
    @GetMapping("/articles/unique-sf-parts")
    public List<Map<String, Object>> uniqueSfPartsByArticle() throws Exception {
        Map<String, LinkedHashMap<String, Object>> articles = new LinkedHashMap<>();

        for (MasterDataRow row : repo.findByCategoryOrderBySourceSheetAscSourceRowAsc(CATEGORY)) {
            Map<String, String> data = mapper.readValue(
                    row.getRowData(), new TypeReference<Map<String, String>>() {});
            String article = clean(data.get("article"));
            if (article.isBlank()) continue;

            LinkedHashMap<String, Object> articleEntry = articles.computeIfAbsent(article, key -> {
                LinkedHashMap<String, Object> entry = new LinkedHashMap<>();
                entry.put("article", key);
                entry.put("uniqueSfParts", new ArrayList<String>());
                entry.put("cuttingParts", new ArrayList<Map<String, Object>>());
                entry.put("_sfSeen", new LinkedHashSet<String>());
                return entry;
            });

            @SuppressWarnings("unchecked")
            Set<String> articleSeen = (Set<String>) articleEntry.get("_sfSeen");
            @SuppressWarnings("unchecked")
            List<String> articleSfParts = (List<String>) articleEntry.get("uniqueSfParts");
            @SuppressWarnings("unchecked")
            List<Map<String, Object>> cuttingRows = (List<Map<String, Object>>) articleEntry.get("cuttingParts");

            LinkedHashSet<String> rowParts = new LinkedHashSet<>();
            for (String field : SF_FIELDS) {
                String part = clean(data.get(field));
                if (!part.isBlank()) rowParts.add(part);
            }
            for (String part : rowParts) {
                String normalized = part.toLowerCase(Locale.ROOT);
                if (articleSeen.add(normalized)) articleSfParts.add(part);
            }

            Map<String, Object> cuttingEntry = new LinkedHashMap<>();
            cuttingEntry.put("cuttingParts", clean(data.get("cuttingParts")));
            cuttingEntry.put("uniqueSfParts", new ArrayList<>(rowParts));
            cuttingRows.add(cuttingEntry);
        }

        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> entry : articles.values()) {
            entry.remove("_sfSeen");
            result.add(entry);
        }
        return result;
    }

    @PostMapping("/records")
    @Transactional
    public ResponseEntity<?> create(@RequestBody Map<String, String> body, Authentication auth) throws Exception {
        if (!isAdmin(auth)) return forbidden();
        Map<String, String> values = validateAndNormalize(body);
        if (values == null) return ResponseEntity.badRequest().body(Map.of("error", "Enter Article, Cutting Parts, select a valid Final SF Part, and upload a supported image under 3 MB if adding an image."));
        MasterDataRow row = new MasterDataRow(CATEGORY, SHEET, 0, mapper.writeValueAsString(values));
        repo.save(row);
        return ResponseEntity.ok(Map.of("message", "Master data record created.", "id", row.getId()));
    }

    @PutMapping("/records/{id}")
    @Transactional
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Map<String, String> body, Authentication auth) throws Exception {
        if (!isAdmin(auth)) return forbidden();
        Optional<MasterDataRow> found = repo.findById(id);
        if (found.isEmpty() || !CATEGORY.equals(found.get().getCategory())) return ResponseEntity.notFound().build();
        Map<String, String> values = validateAndNormalize(body);
        if (values == null) return ResponseEntity.badRequest().body(Map.of("error", "Enter Article, Cutting Parts, select a valid Final SF Part, and upload a supported image under 3 MB if adding an image."));
        MasterDataRow old = found.get();
        old.setRowData(mapper.writeValueAsString(values));
        repo.save(old);
        return ResponseEntity.ok(Map.of("message", "Master data record updated."));
    }

    @DeleteMapping("/records/{id}")
    @Transactional
    public ResponseEntity<?> delete(@PathVariable Long id, Authentication auth) {
        if (!isAdmin(auth)) return forbidden();
        Optional<MasterDataRow> found = repo.findById(id);
        if (found.isEmpty() || !CATEGORY.equals(found.get().getCategory())) return ResponseEntity.notFound().build();
        repo.delete(found.get());
        return ResponseEntity.ok(Map.of("message", "Master data record deleted."));
    }

    private Map<String, String> validateAndNormalize(Map<String, String> body) {
        Map<String, String> values = new LinkedHashMap<>();
        values.put("article", clean(body.get("article")));
        values.put("cuttingParts", clean(body.get("cuttingParts")));
        String articleImage = clean(body.get("articleImage"));
        if (!articleImage.isBlank() && (!articleImage.matches("^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$") || articleImage.length() > 4_300_000)) return null;
        values.put("articleImage", articleImage);
        values.put("allowLRAllocation", "YES".equalsIgnoreCase(clean(body.get("allowLRAllocation"))) ? "YES" : "NO");
        for (int i = 0; i < SF_FIELDS.size(); i++) values.put(SF_FIELDS.get(i), clean(body.get(SF_FIELDS.get(i))));
        String selected = clean(body.get("finalSfPart"));
        boolean exists = SF_FIELDS.stream().map(values::get).anyMatch(v -> !v.isBlank() && v.equals(selected));
        if (values.get("article").isBlank() || values.get("cuttingParts").isBlank() || !exists) return null;
        values.put("finalSfPart", selected);
        for (int i = 1; i <= 7; i++) {
            for (String side : List.of("FolderIn", "FolderOut")) {
                String field = "sfPart" + i + side;
                String value = clean(body.get(field));
                if (!value.isBlank()) {
                    try { if (Double.parseDouble(value) <= 0) return null; }
                    catch (NumberFormatException ex) { return null; }
                }
                values.put(field, value);
            }
        }
        for (String field : LENGTH_FIELDS) {
            String value = clean(body.get(field));
            if (!value.isBlank()) {
                try { if (Double.parseDouble(value) <= 0) return null; }
                catch (NumberFormatException ex) { return null; }
            }
            values.put(field, value);
        }
        return values;
    }

    private String clean(String value) { return value == null ? "" : value.trim(); }
    private boolean isAdmin(Authentication auth) {
        return auth != null && auth.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }
    private ResponseEntity<?> forbidden() { return ResponseEntity.status(403).body(Map.of("error", "Only administrators can manage master data.")); }
}
