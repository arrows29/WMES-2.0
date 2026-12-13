package in.wmes.api;

import in.wmes.domain.MachineIdle;
import in.wmes.domain.ProductionRun;
import in.wmes.domain.ShiftDefinition;
import in.wmes.repo.MachineIdleRepository;
import in.wmes.repo.ProductionRunRepository;
import in.wmes.repo.ShiftDefinitionRepository;
import java.io.ByteArrayOutputStream;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/sf")
public class ProductionExportController {
    private final ProductionRunRepository runs;
    private final MachineIdleRepository idles;
    private final ShiftDefinitionRepository shifts;
    public ProductionExportController(ProductionRunRepository runs, MachineIdleRepository idles, ShiftDefinitionRepository shifts) {
        this.runs = runs; this.idles = idles; this.shifts = shifts;
    }

    @GetMapping("/production-export")
    public ResponseEntity<?> export(@RequestParam String section,
            @RequestParam(required=false) LocalDate fromDate,
            @RequestParam(required=false) LocalDate toDate,
            @RequestParam(required=false) String shift,
            @RequestParam(required=false) String operator,
            @RequestParam(required=false) String article,
            Authentication auth) throws Exception {
        if (auth == null) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required."));
        String normalized = section == null ? "" : section.trim().toUpperCase(Locale.ROOT);
        if (!Set.of("CUTTING", "FALZONI").contains(normalized)) return ResponseEntity.badRequest().body(Map.of("error", "Section must be CUTTING or FALZONI."));
        if (fromDate != null && toDate != null && toDate.isBefore(fromDate)) return ResponseEntity.badRequest().body(Map.of("error", "To Date must be on or after From Date."));
        List<ShiftDefinition> definitions = shifts.findByActiveTrueOrderByStartTimeAsc();
        List<ProductionRun> selected = runs.findAll().stream().filter(r -> isSection(r, normalized))
                .filter(r -> fromDate == null || dateMatches(r, fromDate, toDate, definitions))
                .filter(r -> toDate == null || dateMatches(r, fromDate, toDate, definitions))
                .filter(r -> blank(shift) || "ALL".equalsIgnoreCase(shift) || shift.equalsIgnoreCase(r.getShift()))
                .filter(r -> blank(operator) || operator.equalsIgnoreCase(Objects.toString(r.getOperatorName(), "")))
                .filter(r -> blank(article) || article.equalsIgnoreCase(Objects.toString(r.getArticleCode(), "")))
                .sorted(Comparator.comparing(ProductionRun::getStartAt)).toList();
        List<MachineIdle> idleRows = idles.findAll();
        LocalDateTime now = LocalDateTime.now(ZoneId.of("Asia/Kolkata"));
        String[] headers = {"DATE","ARTICLES","SF PARTS","MACHINE","OPERATOR","SHIFT","SHIFT DATE","START DATE","START TIME","END SHIFT","END DATE","END TIME","TOTAL QTY IN PCS","TOTAL LENGTH","REMARKS","MACHINE RUN TIME"};
        try (Workbook workbook = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet(normalized.equals("CUTTING") ? "Cutting Production" : "Falzoni Production");
            CellStyle headerStyle = workbook.createCellStyle(); Font font = workbook.createFont(); font.setBold(true); headerStyle.setFont(font);
            Row head = sheet.createRow(0); for (int c=0;c<headers.length;c++){Cell cell=head.createCell(c);cell.setCellValue(headers[c]);cell.setCellStyle(headerStyle);}
            int rowNo=1;
            for (ProductionRun run : selected) {
                LocalDateTime end = run.getEndAt()==null ? now : run.getEndAt();
                if (!end.isAfter(run.getStartAt())) continue;
                LocalDate shiftDate=shiftDate(run,definitions);
                String endShift=shiftAt(end,definitions,run.getShift());
                long runSeconds=Math.max(0,Duration.between(run.getStartAt(),end).getSeconds()-idleOverlap(idleRows,run.getMachine(),run.getStartAt(),end));
                Row row=sheet.createRow(rowNo++);
                String part=Objects.toString(run.getComponentName(),"").replaceFirst("^CUTTING: ","");
                String[] values={planningDate(run).toString(),Objects.toString(run.getArticleCode(),""),part,Objects.toString(run.getMachine(),""),Objects.toString(run.getOperatorName(),""),Objects.toString(run.getShift(),""),shiftDate.toString(),run.getStartAt().toLocalDate().toString(),run.getStartAt().toLocalTime().withNano(0).toString(),endShift,run.getEndAt()==null?"":run.getEndAt().toLocalDate().toString(),run.getEndAt()==null?"":run.getEndAt().toLocalTime().withNano(0).toString(),run.getQuantity()==null?"":run.getQuantity().toString(),run.getTotalLength()==null?"":run.getTotalLength().toString(),Objects.toString(run.getRemarks(),""),formatDuration(runSeconds)};
                for(int c=0;c<values.length;c++)row.createCell(c).setCellValue(values[c]);
            }
            for(int c=0;c<headers.length;c++)sheet.autoSizeColumn(c);
            workbook.write(out);
            String filename=normalized.toLowerCase(Locale.ROOT)+"-production-"+LocalDate.now(ZoneId.of("Asia/Kolkata"))+".xlsx";
            return ResponseEntity.ok().contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                    .header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=\""+filename+"\"").body(out.toByteArray());
        }
    }
    private boolean isSection(ProductionRun r,String section){boolean cutting=Objects.toString(r.getComponentName(),"").startsWith("CUTTING: ");return section.equals(cutting?"CUTTING":"FALZONI");}
    /**
     * The planning-flow UI accepts both ISO dates and the legacy dd-MM-yyyy
     * date token in sfKey. The previous exporter only parsed ISO tokens and
     * silently fell back to startAt, which caused valid records to disappear
     * whenever production began on a date later than its planning date.
     */
    private boolean dateMatches(ProductionRun run, LocalDate from, LocalDate to, List<ShiftDefinition> defs) {
        if (run.getStartAt() == null) return false;
        LocalDate actual = run.getStartAt().toLocalDate();
        LocalDate assignedShiftDate = shiftDate(run, defs);
        boolean actualInRange = (from == null || !actual.isBefore(from)) && (to == null || !actual.isAfter(to));
        boolean shiftInRange = (from == null || !assignedShiftDate.isBefore(from)) && (to == null || !assignedShiftDate.isAfter(to));
        return actualInRange || shiftInRange;
    }
    private LocalDate planningDate(ProductionRun r) {
        String key = Objects.toString(r.getSfKey(), "").trim();
        String[] tokens = key.split("_");
        int dateIndex = tokens.length > 0 && "CUT".equalsIgnoreCase(tokens[0]) ? 1 : 0;
        if (dateIndex < tokens.length) {
            String token = tokens[dateIndex].trim();
            for (DateTimeFormatter formatter : List.of(
                    DateTimeFormatter.ISO_LOCAL_DATE,
                    DateTimeFormatter.ofPattern("dd-MM-uuuu"),
                    DateTimeFormatter.ofPattern("dd/MM/uuuu"))) {
                try { return LocalDate.parse(token, formatter); }
                catch (DateTimeParseException ignored) { /* try next supported key format */ }
            }
        }
        return r.getStartAt() == null ? LocalDate.MIN : r.getStartAt().toLocalDate();
    }
    private LocalDate shiftDate(ProductionRun r,List<ShiftDefinition> defs){if(r.getStartAt()==null)return LocalDate.MIN;for(LocalDate day:List.of(r.getStartAt().toLocalDate(),r.getStartAt().toLocalDate().minusDays(1)))for(ShiftDefinition d:defs){if(!d.getName().equalsIgnoreCase(Objects.toString(r.getShift(),"")))continue;LocalDateTime start=day.atTime(d.getStartTime()),end=day.atTime(d.getEndTime());if(!end.isAfter(start))end=end.plusDays(1);if(!r.getStartAt().isBefore(start)&&r.getStartAt().isBefore(end))return day;}return r.getStartAt().toLocalDate();}
    private String shiftAt(LocalDateTime time,List<ShiftDefinition> defs,String fallback){for(LocalDate day:List.of(time.toLocalDate(),time.toLocalDate().minusDays(1)))for(ShiftDefinition d:defs){LocalDateTime start=day.atTime(d.getStartTime()),end=day.atTime(d.getEndTime());if(!end.isAfter(start))end=end.plusDays(1);if(!time.isBefore(start)&&time.isBefore(end))return d.getName();}return Objects.toString(fallback,"");}
    private long idleOverlap(List<MachineIdle> rows,String machine,LocalDateTime from,LocalDateTime to){List<LocalDateTime[]> ranges=new ArrayList<>();for(MachineIdle idle:rows){if(!Objects.equals(Objects.toString(machine,""),Objects.toString(idle.getMachine(),""))||idle.getStartAt()==null)continue;LocalDateTime end=idle.getEndAt()==null?LocalDateTime.now(ZoneId.of("Asia/Kolkata")):idle.getEndAt();LocalDateTime a=idle.getStartAt().isAfter(from)?idle.getStartAt():from,b=end.isBefore(to)?end:to;if(b.isAfter(a))ranges.add(new LocalDateTime[]{a,b});}ranges.sort(Comparator.comparing(a->a[0]));long total=0;LocalDateTime a=null,b=null;for(LocalDateTime[] x:ranges){if(a==null){a=x[0];b=x[1];}else if(!x[0].isAfter(b)){if(x[1].isAfter(b))b=x[1];}else{total+=Duration.between(a,b).getSeconds();a=x[0];b=x[1];}}if(a!=null)total+=Duration.between(a,b).getSeconds();return total;}
    private String formatDuration(long seconds){long minutes=Math.max(0,seconds)/60;return (minutes/60)+"h "+(minutes%60)+"m";}
    private boolean blank(String s){return s==null||s.isBlank();}
}
