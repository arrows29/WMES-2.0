package in.wmes.api;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.wmes.domain.MasterDataRow;
import in.wmes.domain.PlanningRecord;
import in.wmes.repo.MasterDataRowRepository;
import in.wmes.repo.PlanningRecordRepository;
import in.wmes.repo.ProductionRunRepository;
import in.wmes.domain.ProductionRun;
import in.wmes.domain.ShortageRecord;
import in.wmes.domain.ExcessStock;
import in.wmes.domain.ExcessAllocation;
import in.wmes.repo.ExcessAllocationRepository;
import in.wmes.repo.ShortageRecordRepository;
import in.wmes.repo.ExcessStockRepository;
import jakarta.transaction.Transactional;
import org.apache.poi.ss.usermodel.*;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.InputStream;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/planning")
public class PlanningController {
    private static final Pattern MAT_PATTERN = Pattern.compile("^(.*)(\\d{2})([LR])$", Pattern.CASE_INSENSITIVE);
    private static final List<String> SF_FIELDS = List.of("sfPart1","sfPart2","sfPart3","sfPart4","sfPart5","sfPart6","sfPart7");
    private final PlanningRecordRepository plans;
    private final MasterDataRowRepository master;
    private final ObjectMapper mapper;
    private final ProductionRunRepository runs;
    private final ShortageRecordRepository shortages;
    private final ExcessStockRepository excess;
    private final ExcessAllocationRepository allocations;

    public PlanningController(PlanningRecordRepository plans, MasterDataRowRepository master, ObjectMapper mapper, ProductionRunRepository runs, ShortageRecordRepository shortages, ExcessStockRepository excess, ExcessAllocationRepository allocations) {
        this.plans=plans; this.master=master; this.mapper=mapper; this.runs=runs; this.shortages=shortages; this.excess=excess; this.allocations=allocations;
    }

    @PostMapping("/upload") @Transactional
    public ResponseEntity<?> upload(@RequestParam("file") MultipartFile file, Authentication auth) {
        if (!canUpload(auth)) return ResponseEntity.status(403).body(Map.of("error","Only administrators and supervisors can upload planning."));
        if (file == null || file.isEmpty()) return ResponseEntity.badRequest().body(Map.of("error","Choose an Excel .xlsx file."));
        String filename=Optional.ofNullable(file.getOriginalFilename()).orElse("planning.xlsx");
        if (!filename.toLowerCase(Locale.ROOT).endsWith(".xlsx")) return ResponseEntity.badRequest().body(Map.of("error","Only .xlsx files are supported."));
        String batch=UUID.randomUUID().toString();
        List<PlanningRecord> parsed=new ArrayList<>();
        List<String> errors=new ArrayList<>();
        int[] skippedRows={0};
        try (InputStream in=file.getInputStream(); Workbook wb=WorkbookFactory.create(in)) {
            Sheet sheet=wb.getSheetAt(0); if(sheet==null || sheet.getPhysicalNumberOfRows()<2) return ResponseEntity.badRequest().body(Map.of("error","The first worksheet has no planning rows."));
            DataFormatter fmt=new DataFormatter(Locale.ROOT); FormulaEvaluator evaluator=wb.getCreationHelper().createFormulaEvaluator();
            Row header=sheet.getRow(sheet.getFirstRowNum()); if(header==null) return ResponseEntity.badRequest().body(Map.of("error","Header row is missing."));
            Map<String,Integer> cols=new HashMap<>();
            for(Cell c:header) cols.put(normalize(fmt.formatCellValue(c,evaluator)),c.getColumnIndex());
            int dateCol=column(cols,"DATE"), planCol=column(cols,"PLAN NO","PLAN","PLANNO"), slCol=column(cols,"SL NO","SL NO:","SLNO","SL NO."), matCol=column(cols,"MAT.NO","MAT NO","MATNO","MATERIAL NO");
            if(dateCol<0||planCol<0||slCol<0||matCol<0) return ResponseEntity.badRequest().body(Map.of("error","Required columns: DATE, PLAN NO, SL NO, MAT.NO. Please check the first worksheet header."));
            int sizeCol=column(cols,"SIZE"), catCol=column(cols,"CTGY","CATEGORY"), pcCol=column(cols,"PC"), gridSizesCol=column(cols,"GRID SIZES"), gridCol=column(cols,"GRID");
            for(int ri=sheet.getFirstRowNum()+1;ri<=sheet.getLastRowNum();ri++){
                Row row=sheet.getRow(ri); if(row==null) continue;
                String mat=value(row,matCol,fmt,evaluator); if(mat.isBlank() || mat.startsWith("#")) continue;
                try {
                    LocalDate date=parseDateCell(row.getCell(dateCol),fmt,evaluator);
                    String planNo=value(row,planCol,fmt,evaluator).trim();
                    String slNo=value(row,slCol,fmt,evaluator).trim();
                    if(planNo.isBlank()||slNo.isBlank()) throw new IllegalArgumentException("PLAN NO or SL NO is blank");
                    String normalizedMat=mat.trim().toUpperCase(Locale.ROOT).replaceFirst("^FIU-","");
                    Matcher m=MAT_PATTERN.matcher(normalizedMat);
                    if(!m.matches()) throw new IllegalArgumentException("MAT.NO must end with a two-digit size and L/R side");
                    String article=m.group(1), size=m.group(2);
                    String articleCode=planNo+"_"+article;
                    String suppliedSize=sizeCol<0?"":value(row,sizeCol,fmt,evaluator).trim();
                    if(!suppliedSize.isBlank() && suppliedSize.matches("\\d{1,2}")) size=String.format(Locale.ROOT,"%02d",Integer.parseInt(suppliedSize));
                    String colour=article.contains("-")?article.substring(article.lastIndexOf('-')+1):"";
                    parsed.add(new PlanningRecord(batch,filename,date,planNo,slNo,mat.trim(),article,articleCode,size,colour,
                            catCol<0?"":value(row,catCol,fmt,evaluator),pcCol<0?"":value(row,pcCol,fmt,evaluator),
                            gridSizesCol<0?"":value(row,gridSizesCol,fmt,evaluator),gridCol<0?"":value(row,gridCol,fmt,evaluator),auth.getName()));
                } catch(Exception ex){ skippedRows[0]++; if(errors.size()<12) errors.add("Row "+(ri+1)+": "+ex.getMessage()); }
            }
            if(parsed.isEmpty()) return ResponseEntity.badRequest().body(Map.of("error","No valid planning rows were found.","rowErrors",errors));
            // Recalculate the size list and grid from actual uploaded rows, preserving the confirmed min-to-max rule.
            Map<String,List<PlanningRecord>> groups=parsed.stream().collect(Collectors.groupingBy(p->p.getPlanDate()+"|"+p.getPlanNo()+"|"+p.getSlNo()+"|"+p.getArticleCode(),LinkedHashMap::new,Collectors.toList()));
            for(List<PlanningRecord> group:groups.values()){
                List<Integer> sizes=group.stream().map(PlanningRecord::getSize).filter(s->s.matches("\\d{2}" )).map(Integer::parseInt).distinct().sorted().toList();
                if(!sizes.isEmpty()){
                    String list=sizes.stream().map(n->String.format(Locale.ROOT,"%02d",n)).collect(Collectors.joining(","));
                    String grid=String.format(Locale.ROOT,"%02dX%02d",sizes.get(0),sizes.get(sizes.size()-1));
                    group.forEach(p->{p.setGridSizes(list);p.setGrid(grid);});
                }
            }
            plans.saveAll(parsed);
            return ResponseEntity.ok(Map.of("message","Planning uploaded successfully. Existing planning history and Master Data were retained.","batchId",batch,"fileName",filename,"recordsSaved",parsed.size(),"rowsSkipped",skippedRows[0],"rowErrors",errors));
        } catch(Exception ex){ return ResponseEntity.badRequest().body(Map.of("error","Could not read the Excel file: "+Optional.ofNullable(ex.getMessage()).orElse("Invalid workbook"))); }
    }

    @GetMapping("/dates") public List<Map<String,Object>> dates() throws Exception {
        // A132: take one planning, production and master-data snapshot for the whole request.
        // The former implementation re-read all production runs and master rows once per date/article.
        List<PlanningRecord> allPlans=plans.findAllByOrderByPlanDateDescIdAsc();
        if(allPlans.isEmpty()) return List.of();
        List<ProductionRun> allRuns=runs.findAll();
        Map<String,List<Map<String,String>>> masterByArticle=masterDataByArticle();
        Map<LocalDate,List<PlanningRecord>> plansByDate=allPlans.stream().collect(Collectors.groupingBy(PlanningRecord::getPlanDate,()->new TreeMap<>(Comparator.reverseOrder()),Collectors.toList()));
        Map<LocalDate,List<ProductionRun>> runsByDate=new HashMap<>();
        for(ProductionRun run:allRuns){
            String key=Objects.toString(run.getSfKey(),"");
            for(LocalDate date:plansByDate.keySet()) if(key.startsWith(date+"_")||key.startsWith("CUT_"+date+"_")) runsByDate.computeIfAbsent(date,k->new ArrayList<>()).add(run);
        }
        List<Map<String,Object>> result=new ArrayList<>();
        for(var entry:plansByDate.entrySet()){
            LocalDate date=entry.getKey(); List<PlanningRecord> rows=entry.getValue();
            List<Map<String,Object>> progress=articleProgress(rows,date,runsByDate.getOrDefault(date,List.of()),masterByArticle);
            long falzoniTotal=progress.stream().filter(x->((Number)x.getOrDefault("requiredSfPartCount",0)).longValue()>0).count();
            long cuttingTotal=progress.stream().filter(x->((Number)x.getOrDefault("requiredCuttingPartCount",0)).longValue()>0).count();
            long falzoniRequiredParts=progress.stream().mapToLong(x->((Number)x.getOrDefault("requiredSfPartCount",0)).longValue()).sum();
            long falzoniCompletedParts=progress.stream().mapToLong(x->((Number)x.getOrDefault("completedSfPartCount",0)).longValue()).sum();
            long cuttingRequiredParts=progress.stream().mapToLong(x->((Number)x.getOrDefault("requiredCuttingPartCount",0)).longValue()).sum();
            long cuttingCompletedParts=progress.stream().mapToLong(x->((Number)x.getOrDefault("completedCuttingPartCount",0)).longValue()).sum();
            double fp=falzoniRequiredParts==0?0:falzoniCompletedParts*100.0/falzoniRequiredParts;
            double cp=cuttingRequiredParts==0?0:cuttingCompletedParts*100.0/cuttingRequiredParts;
            Map<String,Object> summary=new LinkedHashMap<>();
            summary.put("date",date.toString()); summary.put("displayDate",date.format(DateTimeFormatter.ofPattern("dd-MM-yyyy")));
            summary.put("records",rows.size()); summary.put("falzoniCompletionPercent",Math.round(fp*10)/10.0); summary.put("cuttingCompletionPercent",Math.round(cp*10)/10.0);
            summary.put("falzoniApplicableArticles",falzoniTotal); summary.put("cuttingApplicableArticles",cuttingTotal);
            summary.put("falzoniRequiredParts",falzoniRequiredParts); summary.put("falzoniCompletedParts",falzoniCompletedParts);
            summary.put("cuttingRequiredParts",cuttingRequiredParts); summary.put("cuttingCompletedParts",cuttingCompletedParts);
            summary.put("plannedCuttingPieces",rows.stream().mapToDouble(p->parseQuantity(p.getPc())).sum());
            summary.put("plannedFalzoniMeters",plannedFalzoniMeters(rows,masterByArticle)); result.add(summary);
        }
        return result;
    }
    @DeleteMapping
    @Transactional
    public ResponseEntity<?> deletePlan(@RequestParam String date, Authentication auth) {
        if (!canUpload(auth)) return ResponseEntity.status(403).body(Map.of("error","Only administrators and supervisors can delete planning."));
        try {
            LocalDate planDate=LocalDate.parse(date);
            List<ProductionRun> relatedRuns=runs.findAll().stream().filter(run->{
                String key=Objects.toString(run.getSfKey(),"");
                return key.startsWith(planDate+"_") || key.startsWith("CUT_"+planDate+"_");
            }).toList();
            Set<String> runKeys=relatedRuns.stream().map(ProductionRun::getSfKey).filter(Objects::nonNull).collect(Collectors.toSet());
            Set<String> runIds=relatedRuns.stream().map(run->String.valueOf(run.getId())).collect(Collectors.toSet());

            // Inventory sourceRunKey stores the numeric ProductionRun ID (not sfKey).
            // Match by originating plan date OR by the exact production run ID/key.
            List<ShortageRecord> allShortages=shortages.findAll();
            List<ShortageRecord> relatedShortages=allShortages.stream().filter(item->
                planDate.equals(item.getPlanDate()) || runIds.contains(item.getSourceRunKey()) || runKeys.contains(item.getSourceRunKey())
            ).toList();
            Set<Long> deletedShortageIds=relatedShortages.stream().map(ShortageRecord::getId).filter(Objects::nonNull).collect(Collectors.toSet());

            List<ExcessStock> allExcess=excess.findAll();
            List<ExcessStock> relatedExcess=allExcess.stream().filter(item->
                planDate.equals(item.getPlanDate()) || runIds.contains(item.getSourceRunKey()) || runKeys.contains(item.getSourceRunKey())
            ).toList();
            Set<Long> deletedExcessIds=relatedExcess.stream().map(ExcessStock::getId).filter(Objects::nonNull).collect(Collectors.toSet());

            // Undo coverage supplied by this plan's excess stock to shortages from other plans.
            // This makes the surviving shortage open again for re-allocation.
            List<ExcessAllocation> allocationHistory=allocations.findAll();
            List<ExcessAllocation> allocationsToDelete=allocationHistory.stream().filter(a->
                deletedExcessIds.contains(a.getExcessStockId()) || deletedShortageIds.contains(a.getShortageId())
            ).toList();
            Map<Long,Double> restoreByShortage=new HashMap<>();
            for(ExcessAllocation allocation:allocationsToDelete){
                if(deletedExcessIds.contains(allocation.getExcessStockId()) && !deletedShortageIds.contains(allocation.getShortageId()))
                    restoreByShortage.merge(allocation.getShortageId(),allocation.getCoveredShortageQuantity(),Double::sum);
            }
            for(var entry:restoreByShortage.entrySet()) shortages.findById(entry.getKey()).ifPresent(item->{item.restoreAllocatedQuantity(entry.getValue());shortages.save(item);});
            allocations.deleteAllInBatch(allocationsToDelete);
            shortages.deleteAllInBatch(relatedShortages);
            excess.deleteAllInBatch(relatedExcess);
            runs.deleteAllInBatch(relatedRuns);
            long deleted=plans.deleteByPlanDate(planDate);
            if(deleted==0 && relatedRuns.isEmpty() && relatedShortages.isEmpty() && relatedExcess.isEmpty()) return ResponseEntity.notFound().build();
            Map<String,Object> result=new LinkedHashMap<>(); result.put("message","Plan and all associated production, shortage, excess-stock and derived report/incentive data were permanently deleted."); result.put("planningRowsDeleted",deleted); result.put("productionRunsDeleted",relatedRuns.size()); result.put("shortageRecordsDeleted",relatedShortages.size()); result.put("excessStockRecordsDeleted",relatedExcess.size()); result.put("allocationHistoryDeleted",allocationsToDelete.size()); result.put("otherPlanShortagesReopened",restoreByShortage.size());
            return ResponseEntity.ok(result);
        } catch(DateTimeParseException ex) {
            return ResponseEntity.badRequest().body(Map.of("error","Invalid planning date."));
        }
    }
    @GetMapping("/articles") public List<Map<String,Object>> articles(@RequestParam String date) throws Exception {
        LocalDate d=LocalDate.parse(date);
        List<PlanningRecord> rows=plans.findByPlanDateOrderByPlanNoAscSlNoAscArticleAscSizeAsc(d);
        List<ProductionRun> dateRuns=runs.findAll().stream().filter(run->{String key=Objects.toString(run.getSfKey(),"");return key.startsWith(d+"_")||key.startsWith("CUT_"+d+"_");}).toList();
        return articleProgress(rows,d,dateRuns,masterDataByArticle());
    }
    private Map<String,List<Map<String,String>>> masterDataByArticle() throws Exception {
        Map<String,List<Map<String,String>>> result=new HashMap<>();
        for(MasterDataRow row:master.findByCategoryOrderBySourceSheetAscSourceRowAsc("ARTICLE_CUT_PARTS")){
            try{Map<String,String> data=mapper.readValue(row.getRowData(),new TypeReference<Map<String,String>>(){});String key=canonicalArticle(data.get("article"));if(!key.isBlank())result.computeIfAbsent(key,k->new ArrayList<>()).add(data);}catch(Exception ignored){}
        }
        return result;
    }
    private List<Map<String,Object>> articleProgress(List<PlanningRecord> rows,LocalDate date,List<ProductionRun> dateRuns,Map<String,List<Map<String,String>>> masterByArticle){
        Map<String,Map<String,Object>> grouped=new LinkedHashMap<>();
        for(PlanningRecord p:rows){String identity=p.getArticleCode()+"|"+p.getPlanNo()+"|"+p.getSlNo();Map<String,Object> a=grouped.computeIfAbsent(identity,k->{Map<String,Object>x=new LinkedHashMap<>();x.put("articleCode",p.getArticleCode());x.put("article",p.getArticle());x.put("planNo",p.getPlanNo());x.put("slNo",p.getSlNo());x.put("grid",p.getGrid());x.put("colour",p.getColour());x.put("recordCount",0);return x;});a.put("recordCount",(int)a.get("recordCount")+1);}
        for(Map<String,Object> a:grouped.values()){
            String article=Objects.toString(a.get("article"),""),plan=Objects.toString(a.get("planNo"),""),sl=Objects.toString(a.get("slNo"),"");
            String canonical=canonicalArticle(article);List<ProductionRun> matching=dateRuns.stream().filter(r->canonical.equalsIgnoreCase(canonicalArticle(r.getArticleCode()))&&(plan.isBlank()||hasKeyToken(r.getSfKey(),"PLAN",plan))&&(sl.isBlank()||hasKeyToken(r.getSfKey(),"SL",sl))).toList();
            Set<String> required=new LinkedHashSet<>(),cuttingParts=new LinkedHashSet<>();
            for(Map<String,String> data:masterByArticle.getOrDefault(canonical,List.of())){for(String field:SF_FIELDS){String part=clean(data.get(field));if(!part.isBlank())required.add(part.toUpperCase(Locale.ROOT));}for(String cp:clean(data.get("cuttingParts")).split("[,;/]")){if(!cp.isBlank())cuttingParts.add(cp.trim().toUpperCase(Locale.ROOT));}}
            Set<String> completed=new HashSet<>();boolean active=false;Set<String> completedCuts=new HashSet<>();boolean cActive=false;
            for(ProductionRun run:matching){String component=Objects.toString(run.getComponentName(),"").trim();boolean cut=component.startsWith("CUTTING: ");if(cut){String part=component.replaceFirst("^CUTTING:\s*","").trim().toUpperCase(Locale.ROOT);if("COMPLETED".equals(run.getStatus()))completedCuts.add(part);if("IN_PROGRESS".equals(run.getStatus()))cActive=true;}else{if("IN_PROGRESS".equals(run.getStatus()))active=true;if("COMPLETED".equals(run.getStatus()))completed.add(component.toUpperCase(Locale.ROOT));}}
            completed.retainAll(required);completedCuts.retainAll(cuttingParts);
            boolean fDone=!required.isEmpty()&&completed.containsAll(required),cDone=!cuttingParts.isEmpty()&&completedCuts.containsAll(cuttingParts);
            a.put("requiredSfPartCount",required.size());a.put("completedSfPartCount",completed.size());a.put("requiredCuttingPartCount",cuttingParts.size());a.put("completedCuttingPartCount",completedCuts.size());
            a.put("progressStatus",fDone?"COMPLETED":(active||!completed.isEmpty())?"IN_PROGRESS":"NOT_STARTED");
            a.put("cuttingProgressStatus",cDone?"COMPLETED":(cActive||!completedCuts.isEmpty())?"IN_PROGRESS":"NOT_STARTED");a.put("falzoniCompleted",fDone);a.put("cuttingCompleted",cDone);
        }
        return new ArrayList<>(grouped.values());
    }
    @GetMapping("/falzoni") public Map<String,Object> falzoni(@RequestParam String date,@RequestParam String articleCode,@RequestParam(required=false) String planNo,@RequestParam(required=false) String slNo) throws Exception {
        LocalDate d=LocalDate.parse(date);
        List<PlanningRecord> rows=plans.findByPlanDateAndArticleCodeOrderByPlanNoAscSlNoAscSizeAsc(d,articleCode).stream().filter(p->planNo==null||planNo.isBlank()||p.getPlanNo().equalsIgnoreCase(planNo)).filter(p->slNo==null||slNo.isBlank()||p.getSlNo().equalsIgnoreCase(slNo)).toList();
        if(rows.isEmpty()) return Map.of("articleCode",articleCode,"records",List.of(),"uniqueSfParts",List.of(),"cuttingParts",List.of());
        String article=rows.get(0).getArticle();
        Map<String,Map<String,Object>> cuttingMap=new LinkedHashMap<>();
        LinkedHashSet<String> allParts=new LinkedHashSet<>();
        for(MasterDataRow mr:master.findByCategoryOrderBySourceSheetAscSourceRowAsc("ARTICLE_CUT_PARTS")){
            Map<String,String> data=mapper.readValue(mr.getRowData(),new TypeReference<Map<String,String>>(){});
            if(!same(data.get("article"),article)) continue;
            String cp=clean(data.get("cuttingParts")); if(cp.isBlank()) continue;
            Map<String,Object> entry=cuttingMap.computeIfAbsent(cp.toLowerCase(Locale.ROOT),k->{Map<String,Object> x=new LinkedHashMap<>();x.put("cuttingPart",cp);x.put("sfParts",new LinkedHashSet<String>());x.put("sizeBreakdown",new ArrayList<Map<String,Object>>());x.put("folderSizes",new LinkedHashMap<String,String>());x.put("totalLengthMm",0.0);return x;});
            @SuppressWarnings("unchecked") Set<String> cpParts=(Set<String>)entry.get("sfParts");
            @SuppressWarnings("unchecked") Map<String,String> folderSizes=(Map<String,String>)entry.get("folderSizes");
            for(int sfIndex=1;sfIndex<=7;sfIndex++){String part=clean(data.get("sfPart"+sfIndex));if(!part.isBlank()){cpParts.add(part);allParts.add(part);String in=clean(data.get("sfPart"+sfIndex+"FolderIn")),out=clean(data.get("sfPart"+sfIndex+"FolderOut"));if(!in.isBlank()&&!out.isBlank())folderSizes.put(part,in+" × "+out);}}
            double total=0;
            @SuppressWarnings("unchecked") List<Map<String,Object>> breakdown=(List<Map<String,Object>>)entry.get("sizeBreakdown");
            for(int size=1;size<=13;size++){
                String n=String.format(Locale.ROOT,"%02d",size); double qtyL=0,qtyR=0;
                for(PlanningRecord pr:rows){if(!n.equals(pr.getSize()))continue;double qty=parseQuantity(pr.getPc());String mat=clean(pr.getMatNo()).toUpperCase(Locale.ROOT);if(mat.endsWith("L"))qtyL+=qty;else if(mat.endsWith("R"))qtyR+=qty;}
                double lenL=parseLength(data.get("length"+n+"L")),lenR=parseLength(data.get("length"+n+"R"));
                double reqL=qtyL*lenL,reqR=qtyR*lenR; if(reqL>0||reqR>0){Map<String,Object> line=new LinkedHashMap<>();line.put("size",n);line.put("leftQty",qtyL);line.put("leftLengthMm",lenL);line.put("leftRequiredMm",reqL);line.put("rightQty",qtyR);line.put("rightLengthMm",lenR);line.put("rightRequiredMm",reqR);breakdown.add(line);}
                total+=reqL+reqR;
            }
            // Recalculate total from all configured size rows for this Cutting Part.
            total=breakdown.stream().mapToDouble(v->((Number)v.get("leftRequiredMm")).doubleValue()+((Number)v.get("rightRequiredMm")).doubleValue()).sum();
            entry.put("totalLengthMm",total);entry.put("totalLengthMeters",Math.round(total/10.0)/100.0);
        }
        List<Map<String,Object>> cuts=new ArrayList<>();
        Map<String,Map<String,Object>> uniqueDetails=new LinkedHashMap<>();
        for(Map<String,Object> e:cuttingMap.values()){
            @SuppressWarnings("unchecked") Set<String> set=(Set<String>)e.get("sfParts");
            @SuppressWarnings("unchecked") Map<String,String> folderSizes=(Map<String,String>)e.get("folderSizes");
            double lengthMeters=((Number)e.get("totalLengthMeters")).doubleValue();
            for(String part:set){
                String key=part.toLowerCase(Locale.ROOT);
                Map<String,Object> detail=uniqueDetails.computeIfAbsent(key,k->{
                    Map<String,Object> v=new LinkedHashMap<>();v.put("name",part);v.put("folderSize",folderSizes.getOrDefault(part,""));v.put("requiredLengthMeters",0.0);return v;
                });
                if(clean((String)detail.get("folderSize")).isBlank()&&!clean(folderSizes.get(part)).isBlank())detail.put("folderSize",folderSizes.get(part));
                detail.put("requiredLengthMeters",((Number)detail.get("requiredLengthMeters")).doubleValue()+lengthMeters);
            }
            e.put("sfParts",new ArrayList<>(set));cuts.add(e);
        }
        return Map.of("article",article,"articleCode",articleCode,"uniqueSfParts",allParts,
            "uniqueSfPartDetails",new ArrayList<>(uniqueDetails.values()),"cuttingParts",cuts,
            "records",rows.stream().map(this::rowMap).toList());
    }
    private String canonicalArticle(String value){
        String v=clean(value).toUpperCase(Locale.ROOT);
        return v.replaceFirst("^P\\d+_","");
    }
    private boolean hasKeyToken(String key,String token,String expected){
        if(key==null)return false;
        Matcher matcher=Pattern.compile("(?:^|_)"+Pattern.quote(token)+"-([^_]+)(?:_|$)").matcher(key);
        return matcher.find() && matcher.group(1).equalsIgnoreCase(expected);
    }
    private double plannedFalzoniMeters(List<PlanningRecord> rows,Map<String,List<Map<String,String>>> masterByArticle){
        if(rows==null||rows.isEmpty())return 0d;double totalMm=0d;
        for(PlanningRecord row:rows){List<Map<String,String>> dataRows=masterByArticle.getOrDefault(canonicalArticle(row.getArticle()),List.of());if(dataRows.isEmpty())continue;Map<String,String> data=dataRows.get(0);String size=clean(row.getSize()),mat=clean(row.getMatNo()).toUpperCase(Locale.ROOT),side=mat.endsWith("L")?"L":mat.endsWith("R")?"R":"";if(side.isBlank())continue;totalMm+=parseQuantity(row.getPc())*parseLength(data.get("length"+size+side));}
        return Math.round(totalMm/10.0)/100.0;
    }
    private double parseQuantity(String value){try{return Math.max(0,Double.parseDouble(clean(value).replace(",","")));}catch(Exception ex){return 0;}}
    private double parseLength(String value){try{return Math.max(0,Double.parseDouble(clean(value)));}catch(Exception ex){return 0;}}
    @GetMapping("/cutting") public Map<String,Object> cutting(@RequestParam String date,@RequestParam String articleCode,@RequestParam(required=false) String planNo,@RequestParam(required=false) String slNo){
        LocalDate d=LocalDate.parse(date); List<PlanningRecord> rows=plans.findByPlanDateAndArticleCodeOrderByPlanNoAscSlNoAscSizeAsc(d,articleCode).stream()
                .filter(p->planNo==null||planNo.isBlank()||p.getPlanNo().equalsIgnoreCase(planNo))
                .filter(p->slNo==null||slNo.isBlank()||p.getSlNo().equalsIgnoreCase(slNo)).toList();
        String article=rows.isEmpty()?"":rows.get(0).getArticle(); Map<String,String> cuttingParts=new LinkedHashMap<>(); Map<String,Set<String>> cuttingPartSfParts=new LinkedHashMap<>();
        for(MasterDataRow mr:master.findByCategoryOrderBySourceSheetAscSourceRowAsc("ARTICLE_CUT_PARTS")){
            try{Map<String,String> data=mapper.readValue(mr.getRowData(),new TypeReference<Map<String,String>>(){});if(same(data.get("article"),article)&&!clean(data.get("cuttingParts")).isBlank()){String cp=clean(data.get("cuttingParts"));cuttingParts.putIfAbsent(cp.toLowerCase(Locale.ROOT),cp);Set<String> mapped=cuttingPartSfParts.computeIfAbsent(cp.toLowerCase(Locale.ROOT),k->new LinkedHashSet<>());for(int i=1;i<=7;i++){String sf=clean(data.get("sfPart"+i));if(!sf.isBlank())mapped.add(sf);}}}catch(Exception ignored){}
        }
        Map<String,List<String>> sfMap=new LinkedHashMap<>();cuttingPartSfParts.forEach((k,v)->sfMap.put(cuttingParts.get(k),new ArrayList<>(v)));return Map.of("article",article,"articleCode",articleCode,"cuttingParts",cuttingParts.values(),"cuttingPartSfParts",sfMap,"records",rows.stream().map(this::rowMap).toList());
    }
    private Map<String,Object> rowMap(PlanningRecord p){Map<String,Object> m=new LinkedHashMap<>();m.put("size",p.getSize());m.put("date",p.getPlanDate().toString());m.put("planNo",p.getPlanNo());m.put("slNo",p.getSlNo());m.put("matNo",p.getMatNo());m.put("ctgy",p.getCategoryCode());m.put("pc",p.getPc());m.put("gridSizes",p.getGridSizes());m.put("grid",p.getGrid());m.put("colour",p.getColour());return m;}
    private int column(Map<String,Integer> m,String... names){for(String n:names){Integer i=m.get(normalize(n));if(i!=null)return i;}return -1;}
    private String normalize(String s){return s==null?"":s.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]","");}
    private String value(Row r,int col,DataFormatter f,FormulaEvaluator e){Cell c=r.getCell(col);return c==null?"":f.formatCellValue(c,e).trim();}
    private LocalDate parseDateCell(Cell cell, DataFormatter formatter, FormulaEvaluator evaluator){
        if(cell==null) throw new IllegalArgumentException("DATE is blank");
        try {
            if(cell.getCellType()==CellType.NUMERIC && DateUtil.isCellDateFormatted(cell)) return cell.getLocalDateTimeCellValue().toLocalDate();
            if(cell.getCellType()==CellType.FORMULA){CellValue cv=evaluator.evaluate(cell);if(cv!=null&&cv.getCellType()==CellType.NUMERIC&&DateUtil.isValidExcelDate(cv.getNumberValue()))return DateUtil.getLocalDateTime(cv.getNumberValue()).toLocalDate();}
        } catch(Exception ignored) {}
        String v=formatter.formatCellValue(cell,evaluator);
        if(v==null||v.isBlank()) throw new IllegalArgumentException("DATE is blank");
        for(DateTimeFormatter f:List.of(DateTimeFormatter.ofPattern("d-M-yyyy"),DateTimeFormatter.ofPattern("d/M/yyyy"),DateTimeFormatter.ISO_LOCAL_DATE)){try{return LocalDate.parse(v.trim(),f);}catch(DateTimeParseException ignored){}}
        throw new IllegalArgumentException("DATE must be like 04-11-2026");
    }
    private String clean(String s){return s==null?"":s.trim();} private boolean same(String a,String b){return clean(a).equalsIgnoreCase(clean(b));}
    private boolean canUpload(Authentication a){return a!=null&&a.getAuthorities().stream().anyMatch(x->Set.of("ROLE_ADMIN","ROLE_SUPERVISOR").contains(x.getAuthority()));}
}
