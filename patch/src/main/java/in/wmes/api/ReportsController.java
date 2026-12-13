package in.wmes.api;

import in.wmes.domain.*;
import in.wmes.repo.*;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.regex.*;

@RestController
@RequestMapping("/api/reports")
public class ReportsController {
    private final ProductionRunRepository runs;
    private final ShiftDefinitionRepository shifts;
    private final MachineIdleRepository idles;
    private final MachineShiftAvailabilityRepository availability;
    private final ShortageRecordRepository shortages;
    private final TimeStudyStandardRepository standards;

    public ReportsController(ProductionRunRepository runs, ShiftDefinitionRepository shifts,
            MachineIdleRepository idles, MachineShiftAvailabilityRepository availability,
            ShortageRecordRepository shortages, TimeStudyStandardRepository standards) {
        this.runs=runs; this.shifts=shifts; this.idles=idles; this.availability=availability;
        this.shortages=shortages; this.standards=standards;
    }

    @GetMapping("/shift-performance")
    public ResponseEntity<?> shiftPerformance(
            @RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required=false) String shift,
            @RequestParam(required=false) String section,
            @RequestParam(required=false) String machine,
            @RequestParam(required=false) String article,
            @RequestParam(required=false) String operator) {
        if(toDate.isBefore(fromDate)) return ResponseEntity.badRequest().body(Map.of("error","To Date must be on or after From Date."));
        if(ChronoUnit.DAYS.between(fromDate,toDate)>366) return ResponseEntity.badRequest().body(Map.of("error","Select a date range of 366 days or less."));
        List<ShiftDefinition> defs=shifts.findByActiveTrueOrderByStartTimeAsc();
        List<ProductionRun> allRuns=runs.findAll();
        List<MachineIdle> allIdle=idles.findAll();
        List<ShortageRecord> allShortages=shortages.findAll();
        List<TimeStudyStandard> allStandards=standards.findByActiveTrueOrderByArticleCodeAscPartTypeAscPartNameAsc();
        Map<String,MachineShiftAvailability> availMap=new HashMap<>();
        for(LocalDate d=fromDate.minusDays(1);!d.isAfter(toDate);d=d.plusDays(1)) {
            for(ShiftDefinition def:defs) {
                if(!blank(shift)&&!"ALL".equalsIgnoreCase(shift)&&!def.getName().equalsIgnoreCase(shift)) continue;
                for(MachineShiftAvailability a:availability.findByAvailabilityDateAndShiftNameOrderByMachineNameAsc(d,def.getName()))
                    availMap.put(a.getMachineName().toLowerCase(Locale.ROOT)+"|"+d+"|"+def.getName().toLowerCase(Locale.ROOT),a);
            }
        }
        LocalDateTime now=LocalDateTime.now(ZoneId.of("Asia/Kolkata"));
        List<Map<String,Object>> rows=new ArrayList<>();
        for(LocalDate d=fromDate.minusDays(1);!d.isAfter(toDate);d=d.plusDays(1)) {
            for(ShiftDefinition def:defs) {
                if(!blank(shift)&&!"ALL".equalsIgnoreCase(shift)&&!def.getName().equalsIgnoreCase(shift)) continue;
                LocalDateTime ss=d.atTime(def.getStartTime());
                LocalDateTime se=d.atTime(def.getEndTime()); if(!def.getEndTime().isAfter(def.getStartTime())) se=se.plusDays(1);
                if(d.isBefore(fromDate)||d.isAfter(toDate)) continue;
                for(ProductionRun run:allRuns) {
                    boolean cutting=Objects.toString(run.getComponentName(),"").startsWith("CUTTING: ");
                    String sec=cutting?"CUTTING":"FALZONI";
                    if(!blank(section)&&!"ALL".equalsIgnoreCase(section)&&!sec.equalsIgnoreCase(section)) continue;
                    if(!blank(machine)&&!contains(run.getMachine(),machine)) continue;
                    if(!blank(article)&&!contains(cleanArticle(run.getArticleCode()),article)) continue;
                    if(!blank(operator)&&!contains(run.getOperatorName(),operator)) continue;
                    LocalDateTime rs=run.getStartAt(); if(rs==null) continue;
                    LocalDateTime re=run.getEndAt(); boolean inProgress="IN_PROGRESS".equalsIgnoreCase(run.getStatus());
                    LocalDateTime effectiveEnd;
                    if(inProgress) effectiveEnd=now.isBefore(se)?se:now;
                    else effectiveEnd=re;
                    if(effectiveEnd==null||!rs.isBefore(se)||!effectiveEnd.isAfter(ss)) continue;
                    LocalDateTime from=max(rs,ss), to=min(effectiveEnd,se);
                    if(!to.isAfter(from)) continue;
                    long overlapSec=Duration.between(from,to).getSeconds();
                    long idleSec=idleOverlap(allIdle,run.getMachine(),from,to);
                    long productiveSec=Math.max(0,overlapSec-idleSec);
                    long fullRunSec=Duration.between(rs,inProgress?now:re).getSeconds();
                    long fullIdleSec=idleOverlap(allIdle,run.getMachine(),rs,inProgress?now:re);
                    long fullProductiveSec=Math.max(1,fullRunSec-fullIdleSec);
                    double share=(double)productiveSec/fullProductiveSec;
                    boolean estimated=inProgress;
                    Double lengthM=null; Integer qty=null; Double expectedLengthM=null;
                    TimeStudyStandard standard=findStandard(allStandards,run,cutting);
                    if(cutting) {
                        if(run.getQuantity()!=null) qty=(int)Math.round(run.getQuantity()*share);
                    } else if(inProgress) {
                        if(standard!=null) { expectedLengthM=standard.getRateMmPerSecond()*productiveSec/1000.0; lengthM=expectedLengthM; }
                    } else if(run.getTotalLength()!=null) {
                        lengthM=run.getTotalLength()*share;
                        if(standard!=null) expectedLengthM=standard.getRateMmPerSecond()*productiveSec/1000.0;
                    }
                    double damage=0;
                    if(cutting&&!inProgress&&re!=null&&!re.isBefore(ss)&&re.isBefore(se)) {
                        for(ShortageRecord sr:allShortages) if(Objects.equals(sr.getSourceRunKey(),run.getSfKey())) damage+=sr.getOriginalShortage();
                    }
                    Double quality=null;
                    if(cutting&&qty!=null&&qty>0) quality=Math.max(0,Math.min(100,(qty-damage)/qty*100.0));
                    Double performance=null;
                    if(!cutting&&standard!=null&&expectedLengthM!=null&&expectedLengthM>0&&lengthM!=null)
                        performance=Math.max(0,lengthM/expectedLengthM*100.0);
                    MachineShiftAvailability av=availMap.get(Objects.toString(run.getMachine(),"").toLowerCase(Locale.ROOT)+"|"+d+"|"+def.getName().toLowerCase(Locale.ROOT));
                    Double machineAvail=av==null?null:("AVAILABLE".equalsIgnoreCase(av.getAvailability())?100d:0d);
                    long shiftSec=Duration.between(ss,se).getSeconds();
                    long shiftIdleSec=idleOverlap(allIdle,run.getMachine(),ss,se);
                    Double availabilityPct=machineAvail==null?null:(machineAvail==0?0d:Math.max(0,Math.min(100,(shiftSec-shiftIdleSec)/(double)shiftSec*100.0)));
                    Double utilizationPct=shiftSec==0?null:round(productiveSec/(double)shiftSec*100.0);
                    Double oee=(availabilityPct!=null&&performance!=null&&quality!=null)?availabilityPct*performance*quality/10000.0:null;
                    Map<String,Object> row=new LinkedHashMap<>();
                    row.put("shiftDate",d.toString()); row.put("shift",def.getName()); row.put("section",sec);
                    row.put("runId",run.getId()); row.put("sfKey",run.getSfKey()); row.put("article",cleanArticle(run.getArticleCode()));
                    row.put("planNo",plan(run.getSfKey())); row.put("slNo",sl(run.getSfKey()));
                    row.put("part",cutting?Objects.toString(run.getComponentName(),"").replaceFirst("^CUTTING: ",""):run.getComponentName());
                    row.put("machine",run.getMachine()); row.put("operator",run.getOperatorName());
                    row.put("startAt",from.toString()); row.put("segmentEnd",to.toString()); row.put("status",run.getStatus());
                    row.put("runMinutes",round(productiveSec/60d)); row.put("idleMinutes",round(idleSec/60d));
                    row.put("quantity",qty); row.put("lengthMeters",lengthM==null?null:round(lengthM));
                    row.put("expectedLengthMeters",expectedLengthM==null?null:round(expectedLengthM)); row.put("damageQuantity",round(damage));
                    row.put("availabilityPercent",availabilityPct==null?null:round(availabilityPct)); row.put("utilizationPercent",utilizationPct);
                    row.put("performancePercent",performance==null?null:round(performance));
                    row.put("qualityPercent",quality==null?null:round(quality)); row.put("oeePercent",oee==null?null:round(oee));
                    row.put("estimated",estimated); row.put("availabilityStatus",av==null?"NOT_RECORDED":av.getAvailability());
                    rows.add(row);
                }
            }
        }
        Map<String,Object> out=new LinkedHashMap<>(); out.put("rows",rows); out.put("shifts",defs.stream().map(ShiftDefinition::getName).toList());
        out.put("recordCount",rows.size()); out.put("note","Completed run output is apportioned across overlapping shifts by productive time. In-progress Falzoni length is estimated from the A35 Time Study rate. Cutting quantity is reported from recorded quantities; no cycle-time standard exists to estimate unfinished pieces. OEE is shown only when all required components are available.");
        return ResponseEntity.ok(out);
    }

    @GetMapping("/incentives")
    public ResponseEntity<?> incentives(@RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required=false) String shift,@RequestParam(required=false) String operator,
            @RequestParam(required=false) String article) {
        if(toDate.isBefore(fromDate)) return ResponseEntity.badRequest().body(Map.of("error","To Date must be on or after From Date."));
        if(ChronoUnit.DAYS.between(fromDate,toDate)>366) return ResponseEntity.badRequest().body(Map.of("error","Select a date range of 366 days or less."));
        List<ShiftDefinition> defs=shifts.findByActiveTrueOrderByStartTimeAsc(); List<ProductionRun> all=runs.findAll();
        List<MachineIdle> allIdle=idles.findAll(); List<TimeStudyStandard> stds=standards.findByActiveTrueOrderByArticleCodeAscPartTypeAscPartNameAsc();
        LocalDateTime now=LocalDateTime.now(ZoneId.of("Asia/Kolkata")); List<Map<String,Object>> rows=new ArrayList<>();
        for(LocalDate d=fromDate;!d.isAfter(toDate);d=d.plusDays(1)) for(ShiftDefinition def:defs) {
            if(!blank(shift)&&!"ALL".equalsIgnoreCase(shift)&&!shift.equalsIgnoreCase(def.getName())) continue;
            LocalDateTime ss=d.atTime(def.getStartTime()),se=d.atTime(def.getEndTime());if(!def.getEndTime().isAfter(def.getStartTime()))se=se.plusDays(1);
            for(ProductionRun r:all) {
                if(Objects.toString(r.getComponentName(),"").startsWith("CUTTING: "))continue;
                if(!contains(cleanArticle(r.getArticleCode()),Objects.toString(article,""))||!contains(r.getOperatorName(),Objects.toString(operator,"")))continue;
                LocalDateTime rs=r.getStartAt();if(rs==null)continue;boolean inProgress="IN_PROGRESS".equalsIgnoreCase(r.getStatus());
                LocalDateTime end=inProgress?(now.isBefore(se)?se:now):r.getEndAt();if(end==null||!rs.isBefore(se)||!end.isAfter(ss))continue;
                LocalDateTime a=max(rs,ss),b=min(end,se);if(!b.isAfter(a))continue;
                long productive=Math.max(0,Duration.between(a,b).getSeconds()-idleOverlap(allIdle,r.getMachine(),a,b));
                long total=Math.max(1,Duration.between(rs,inProgress?now:r.getEndAt()).getSeconds()-idleOverlap(allIdle,r.getMachine(),rs,inProgress?now:r.getEndAt()));
                double share=(double)productive/total;TimeStudyStandard st=findStandard(stds,r,false);
                Double standardLength=st==null?null:round(st.getRateMmPerSecond()*productive/1000d);
                Double actualLength=inProgress?null:(r.getTotalLength()==null?null:round(r.getTotalLength()*share));
                Double efficiency=(!inProgress&&actualLength!=null&&standardLength!=null&&standardLength>0)?round(actualLength/standardLength*100d):null;
                Map<String,Object> m=new LinkedHashMap<>();m.put("planDate",d.toString());m.put("article",cleanArticle(r.getArticleCode()));m.put("sfPart",r.getComponentName());m.put("machine",r.getMachine());m.put("operator",r.getOperatorName());m.put("shift",def.getName());m.put("runMinutes",round(productive/60d));m.put("lengthMeters",actualLength);m.put("estimatedLengthMeters",inProgress?standardLength:null);m.put("standardLengthMeters",standardLength);m.put("efficiencyPercent",efficiency);m.put("incentivePercentage",efficiency);m.put("status",r.getStatus());m.put("estimated",inProgress);m.put("timeStudyUnit",st==null?"":st.getRateUnit());rows.add(m);
            }
        }
        rows.sort(Comparator.comparing(x->Objects.toString(x.get("planDate"),"")+Objects.toString(x.get("shift"),"")+Objects.toString(x.get("operator"),"")));
        Map<String,Object> out=new LinkedHashMap<>();out.put("rows",rows);out.put("recordCount",rows.size());out.put("basis","Each run is split across Admin Console shift windows. Actual Falzoni length is apportioned by productive seconds. Standard length is the A35 rate multiplied by productive seconds. Efficiency/incentive basis percentage = actual length ÷ standard length × 100. In-progress standard length is an estimate; no actual efficiency is assigned until production is completed. This is a performance percentage, not a monetary payout.");return ResponseEntity.ok(out);
    }

    private TimeStudyStandard findStandard(List<TimeStudyStandard> list,ProductionRun r,boolean cutting){String type=cutting?"CUTTING":"SF";String part=Objects.toString(r.getComponentName(),"").replaceFirst("^CUTTING: ","").trim();String art=cleanArticle(r.getArticleCode());return list.stream().filter(s->s.getPartType().equalsIgnoreCase(type)&&s.getPartName().equalsIgnoreCase(part)&&(s.getArticleCode().equalsIgnoreCase(art)||s.getArticleCode().equalsIgnoreCase(r.getArticleCode()))).findFirst().orElse(null);}
    private long idleOverlap(List<MachineIdle> list,String machine,LocalDateTime from,LocalDateTime to){long sum=0;for(MachineIdle x:list){if(!Objects.equals(Objects.toString(x.getMachine(),"").toLowerCase(Locale.ROOT),Objects.toString(machine,"").toLowerCase(Locale.ROOT)))continue;LocalDateTime a=x.getStartAt(),b=x.getEndAt()==null?to:x.getEndAt();LocalDateTime s=max(a,from),e=min(b,to);if(e.isAfter(s))sum+=Duration.between(s,e).getSeconds();}return sum;}
    private LocalDate planningDate(ProductionRun r){String k=Objects.toString(r.getSfKey(),"");Matcher m=Pattern.compile("^(?:CUT_)?(\\d{4}-\\d{2}-\\d{2})").matcher(k);try{if(m.find())return LocalDate.parse(m.group(1));}catch(Exception ignored){}return r.getStartAt()==null?null:r.getStartAt().toLocalDate();}
    private String cleanArticle(String s){return Objects.toString(s,"").replaceFirst("(?i)^P[0-9]+_","");}
    private String plan(String k){Matcher m=Pattern.compile("(?:^|_)PLAN-([^_]+)").matcher(Objects.toString(k,""));return m.find()?m.group(1):"";}
    private String sl(String k){Matcher m=Pattern.compile("(?:^|_)SL-([^_]+)").matcher(Objects.toString(k,""));return m.find()?m.group(1):"";}
    private boolean contains(String a,String b){return Objects.toString(a,"").toLowerCase(Locale.ROOT).contains(b.trim().toLowerCase(Locale.ROOT));}
    private boolean blank(String s){return s==null||s.isBlank();}
    private LocalDateTime min(LocalDateTime a,LocalDateTime b){return a.isBefore(b)?a:b;} private LocalDateTime max(LocalDateTime a,LocalDateTime b){return a.isAfter(b)?a:b;}
    private double round(double x){return Math.round(x*100d)/100d;}
}
