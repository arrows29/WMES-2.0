package in.wmes.api;
import in.wmes.domain.ExcessStock;
import in.wmes.domain.ShortageRecord;
import in.wmes.domain.ProductionRun;import in.wmes.repo.ProductionRunRepository;import in.wmes.repo.MachineIdleRepository;import in.wmes.repo.PlanningRecordRepository;import in.wmes.repo.MasterDataRowRepository;import in.wmes.repo.ShortageRecordRepository;import in.wmes.repo.ExcessStockRepository;import in.wmes.domain.PlanningRecord;import in.wmes.domain.MasterDataRow;import in.wmes.domain.ShiftDefinition;import in.wmes.domain.FactoryMachine;import in.wmes.domain.MachineAvailabilityHistory;import in.wmes.repo.ShiftDefinitionRepository;import in.wmes.repo.FactoryMachineRepository;import in.wmes.repo.MachineAvailabilityHistoryRepository;import in.wmes.repo.MachineShiftAvailabilityRepository;import com.fasterxml.jackson.core.type.TypeReference;import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;import jakarta.validation.constraints.*;
import java.time.LocalDateTime;import java.util.*;
import org.springframework.http.*;import org.springframework.transaction.annotation.Transactional;import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
@RestController @RequestMapping("/api/sf")
public class SfProductionController {
 private final ProductionRunRepository runs;
 private final MachineIdleRepository idles; private final PlanningRecordRepository plans; private final MasterDataRowRepository master; private final ObjectMapper mapper; private final ShortageRecordRepository shortageRecords; private final ExcessStockRepository excessStocks; private final ShiftDefinitionRepository shifts; private final FactoryMachineRepository machines; private final MachineShiftAvailabilityRepository assignments; private final MachineAvailabilityHistoryRepository assignmentHistory;
 public SfProductionController(ProductionRunRepository runs,MachineIdleRepository idles,PlanningRecordRepository plans,MasterDataRowRepository master,ObjectMapper mapper,ShortageRecordRepository shortageRecords,ExcessStockRepository excessStocks,ShiftDefinitionRepository shifts,FactoryMachineRepository machines,MachineShiftAvailabilityRepository assignments,MachineAvailabilityHistoryRepository assignmentHistory){this.runs=runs;this.idles=idles;this.plans=plans;this.master=master;this.mapper=mapper;this.shortageRecords=shortageRecords;this.excessStocks=excessStocks;this.shifts=shifts;this.machines=machines;this.assignments=assignments;this.assignmentHistory=assignmentHistory;}
 public record StartRequest(@NotBlank String sfKey,@NotBlank String articleCode,@NotBlank String componentName,
  @NotBlank String machine,String operatorName,String secondOperator,String shift,@NotNull LocalDateTime startAt,Double plannedLengthMeters,Integer plannedQuantity,String folderSize,List<Long> linkedShortageIds){}
 public record CompleteRequest(@NotNull LocalDateTime endAt,@Min(0) Integer quantity,Double totalLength,String remarks,String completionOperatorName,String quantityBreakdownJson){}
 @GetMapping("/eligible-shortages") public ResponseEntity<?> eligibleShortages(@RequestParam String articleCode,@RequestParam String componentName,@RequestParam(required=false) String folderSize,@RequestParam(required=false) String currentPlanningDate,@RequestParam(required=false) String currentPlanNo,@RequestParam(required=false) String currentSlNo){
  try{return ResponseEntity.ok(findEligibleShortages(articleCode,componentName,folderSize,currentPlanningDate,currentPlanNo,currentSlNo));}
  catch(Exception ex){return ResponseEntity.badRequest().body(Map.of("error","Unable to identify eligible Falzoni shortages: "+ex.getMessage()));}
 }
 @GetMapping("/assignment-at") public ResponseEntity<?> assignmentAt(@RequestParam String machine,@RequestParam LocalDateTime at){
  try{return ResponseEntity.ok(resolveAssignment(machine,at));}catch(Exception ex){return ResponseEntity.badRequest().body(Map.of("error",Objects.toString(ex.getMessage(),"Could not resolve shift assignment.")));}
 }
 private Map<String,Object> resolveAssignment(String machineName,LocalDateTime at){
  FactoryMachine machine=machines.findByNameIgnoreCase(machineName).orElse(null);
  if(machine==null)return Map.of("shift","NOT ASSIGNED","shiftDate",at.toLocalDate().toString(),"operatorName","NOT ASSIGNED","assigned",false,"machineFound",false);
  ShiftDefinition matched=null;java.time.LocalDate shiftDate=at.toLocalDate();
  for(ShiftDefinition def:shifts.findByActiveTrueOrderByStartTimeAsc()){
   boolean overnight=!def.getEndTime().isAfter(def.getStartTime());boolean inside;
   if(overnight){inside=!at.toLocalTime().isBefore(def.getStartTime())||at.toLocalTime().isBefore(def.getEndTime());if(at.toLocalTime().isBefore(def.getEndTime()))shiftDate=at.toLocalDate().minusDays(1);}
   else inside=!at.toLocalTime().isBefore(def.getStartTime())&&at.toLocalTime().isBefore(def.getEndTime());
   if(inside){matched=def;break;}
  }
  if(matched==null)return Map.of("shift","NOT ASSIGNED","shiftDate",at.toLocalDate().toString(),"operatorName","NOT ASSIGNED","assigned",false,"machineFound",true);
  if(!( !matched.getEndTime().isAfter(matched.getStartTime()) && at.toLocalTime().isBefore(matched.getEndTime())))shiftDate=at.toLocalDate();
  List<MachineAvailabilityHistory> events=assignmentHistory.findByMachineIdAndAvailabilityDateAndShiftNameOrderBySavedAtAsc(machine.getId(),shiftDate,matched.getName());
  MachineAvailabilityHistory effective=events.stream().filter(x->!x.getSavedAt().isAfter(at)).max(Comparator.comparing(MachineAvailabilityHistory::getSavedAt)).orElse(null);
  String operator;
  if(effective!=null)operator=Objects.toString(effective.getOperatorName(),"").trim();
  else if(events.isEmpty())operator=assignments.findByMachineIdAndAvailabilityDateAndShiftName(machine.getId(),shiftDate,matched.getName()).map(x->Objects.toString(x.getOperatorName(),"").trim()).orElse("");
  else operator="";
  if(operator.isBlank())operator="NOT ASSIGNED";
  return Map.of("shift",matched.getName(),"shiftDate",shiftDate.toString(),"operatorName",operator,"assigned",!"NOT ASSIGNED".equals(operator),"machineFound",true);
 }
 @GetMapping("/runs") public List<ProductionRun> list(@RequestParam(required=false) String status){
  return status==null||status.isBlank()?runs.findTop200ByOrderByStartAtDesc():runs.findByStatusOrderByStartAtDesc(status.toUpperCase());
 }
 @GetMapping("/runs/{id}") public ResponseEntity<?> getRun(@PathVariable Long id){
  ProductionRun run=runs.findById(id).orElse(null);
  if(run==null)return ResponseEntity.notFound().build();
  return ResponseEntity.ok(run);
 }
 @PostMapping("/runs/start") @Transactional public ResponseEntity<?> start(@Valid @RequestBody StartRequest r,Authentication auth){
  if(r.componentName().startsWith("CUTTING: ")){
   try {
    String[] keyParts=r.sfKey().split("_");
    if(keyParts.length<4)return ResponseEntity.badRequest().body(Map.of("error","Invalid Cutting production key."));
    java.time.LocalDate planDate=java.time.LocalDate.parse(keyParts[1]);
    List<PlanningRecord> planRows=plans.findByPlanDateAndArticleCodeOrderByPlanNoAscSlNoAscSizeAsc(planDate,r.articleCode());
    java.util.regex.Matcher planToken=java.util.regex.Pattern.compile("(?:^|_)PLAN-([^_]+)").matcher(r.sfKey());
    java.util.regex.Matcher slToken=java.util.regex.Pattern.compile("(?:^|_)SL-([^_]+)").matcher(r.sfKey());
    String selectedPlan=planToken.find()?planToken.group(1):null, selectedSl=slToken.find()?slToken.group(1):null;
    if(selectedPlan!=null)planRows=planRows.stream().filter(p->p.getPlanNo().equalsIgnoreCase(selectedPlan)).toList();
    if(selectedSl!=null)planRows=planRows.stream().filter(p->p.getSlNo().equalsIgnoreCase(selectedSl)).toList();
    if(planRows.isEmpty())return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error","Cutting cannot start because the selected Article has no planning rows for this date."));
    String article=planRows.get(0).getArticle(); String selectedCut=r.componentName().substring("CUTTING: ".length());
    Set<String> requiredSf=new LinkedHashSet<>();
    for(MasterDataRow mr:master.findByCategoryOrderBySourceSheetAscSourceRowAsc("ARTICLE_CUT_PARTS")){
     Map<String,String> md=mapper.readValue(mr.getRowData(),new TypeReference<Map<String,String>>(){});
     if(article.equalsIgnoreCase(Objects.toString(md.get("article"),"")) && selectedCut.equalsIgnoreCase(Objects.toString(md.get("cuttingParts"),"")))
      for(int i=1;i<=7;i++){String part=Objects.toString(md.get("sfPart"+i),"").trim();if(!part.isBlank())requiredSf.add(part);}
    }
    if(requiredSf.isEmpty())return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error","Cutting cannot start because no SF Part association was found for this Cutting Part in Master Data."));
    List<ProductionRun> articleRuns=runs.findAll();
    java.util.regex.Matcher supplementaryMatcher=java.util.regex.Pattern.compile("_SUPP-(\\d+)$").matcher(r.sfKey());
    if(supplementaryMatcher.find()){
     Long shortageId=Long.valueOf(supplementaryMatcher.group(1));
     var shortage=shortageRecords.findById(shortageId).orElse(null);
     if(shortage==null||!shortage.getArticleCode().equalsIgnoreCase(r.articleCode())||!shortage.getCuttingPart().equalsIgnoreCase(selectedCut)||shortage.getRemainingShortage()<=0.000001||!"AWAITING_CUTTING".equals(shortage.getStatus()))
      return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error","The selected supplementary Cutting does not match an open shortage for this Article and Cutting Part."));
     String supplementaryToken="_SUPP-"+shortageId;
     List<String> pending=requiredSf.stream().filter(part->articleRuns.stream().noneMatch(run->run.getArticleCode().equals(r.articleCode())&&run.getComponentName().equalsIgnoreCase(part)&&run.getSfKey().startsWith(planDate+"_")&&run.getSfKey().contains(supplementaryToken)&&
      (selectedPlan==null||run.getSfKey().contains("PLAN-"+selectedPlan))&&(selectedSl==null||run.getSfKey().contains("SL-"+selectedSl))&&"COMPLETED".equals(run.getStatus()))).toList();
     if(!pending.isEmpty())return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error","Supplementary Cutting is locked. Complete every associated supplementary Falzoni SF Part first.","pendingSfParts",pending,"code","SUPPLEMENTARY_SF_PARTS_NOT_COMPLETED"));
    }else{
     List<String> pending=requiredSf.stream().filter(part->articleRuns.stream().noneMatch(run->run.getArticleCode().equals(r.articleCode())&&run.getComponentName().equalsIgnoreCase(part)&&run.getSfKey().startsWith(planDate+"_")&&(selectedPlan==null||run.getSfKey().contains("PLAN-"+selectedPlan))&&(selectedSl==null||run.getSfKey().contains("SL-"+selectedSl))&&"COMPLETED".equals(run.getStatus()))).toList();
     if(!pending.isEmpty())return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error","Cutting is locked. Complete all associated Falzoni SF Parts first.","pendingSfParts",pending,"code","SF_PARTS_NOT_COMPLETED"));
    }
   }catch(Exception ex){return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error","Could not validate Falzoni completion before Cutting: "+ex.getMessage()));}
  }
  String selectedMachine=r.machine().trim();
  if(idles.existsByMachineIgnoreCaseAndStatus(selectedMachine,"OPEN")){
   return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error","Production cannot be started because machine '"+selectedMachine+"' has an open Machine Idle / Breakdown entry. Close the idle entry first, then try again.","code","MACHINE_HAS_OPEN_IDLE_ENTRY"));
  }
  java.util.regex.Matcher anySupplementary=java.util.regex.Pattern.compile("_SUPP-(\\d+)$").matcher(Objects.toString(r.sfKey(),""));
  if(anySupplementary.find()){
   String token="_SUPP-"+anySupplementary.group(1);
   ProductionRun priorSupplementary=runs.findAll().stream().filter(x->x.getArticleCode().equals(r.articleCode())&&x.getComponentName().equalsIgnoreCase(r.componentName())&&Objects.toString(x.getSfKey(),"").contains(token)).max(Comparator.comparing(ProductionRun::getStartAt)).orElse(null);
   if(priorSupplementary!=null)return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error","Supplementary production for this shortage and operation already exists. Open the existing record.","existingRunId",priorSupplementary.getId(),"status",priorSupplementary.getStatus()));
  }
  var existing=runs.findBySfKey(r.sfKey()).orElse(null);
  if(existing!=null) return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error","This SF operation already has a production record.","existingRunId",existing.getId(),"status",existing.getStatus()));
  if(!r.componentName().startsWith("CUTTING: ")&&!r.sfKey().contains("_SUPP-")){
   String planDate=Objects.toString(r.sfKey(),"").split("_",2)[0];
   java.util.regex.Matcher requestedPlan=java.util.regex.Pattern.compile("(?:^|_)PLAN-([^_]+)").matcher(Objects.toString(r.sfKey(),""));
   java.util.regex.Matcher requestedSl=java.util.regex.Pattern.compile("(?:^|_)SL-([^_]+)").matcher(Objects.toString(r.sfKey(),""));
   String planIdentity=requestedPlan.find()?requestedPlan.group(1):null,slIdentity=requestedSl.find()?requestedSl.group(1):null;
   var sameOperation=runs.findAll().stream().filter(x->x.getArticleCode().equals(r.articleCode())&&x.getComponentName().equalsIgnoreCase(r.componentName())&&Objects.toString(x.getSfKey(),"").startsWith(planDate+"_")&&(planIdentity==null||Objects.toString(x.getSfKey(),"").contains("PLAN-"+planIdentity))&&(slIdentity==null||Objects.toString(x.getSfKey(),"").contains("SL-"+slIdentity))).findFirst().orElse(null);
   if(sameOperation!=null)return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error","This SF Part already has a production record for the selected planning date. Open the existing record instead of starting another.","existingRunId",sameOperation.getId(),"status",sameOperation.getStatus()));
  }
  java.util.regex.Matcher sfSupplementary=java.util.regex.Pattern.compile("_SUPP-(\\d+)$").matcher(Objects.toString(r.sfKey(),""));
  if(sfSupplementary.find()&&!r.componentName().startsWith("CUTTING: ")){
   Long shortageId=Long.valueOf(sfSupplementary.group(1));
   ShortageRecord shortage=shortageRecords.findById(shortageId).orElse(null);
   if(shortage==null||shortage.getRemainingShortage()<=0.000001||"RESOLVED".equals(shortage.getStatus())||"DELETED".equals(shortage.getStatus()))
    return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error","This supplementary shortage is no longer open."));
   try{shortage.markFalzoniStarted();shortageRecords.save(shortage);}catch(IllegalStateException ex){return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error",ex.getMessage()));}
  }
  Map<String,Object> startAssignment=resolveAssignment(r.machine(),r.startAt());String startShift=Objects.toString(startAssignment.get("shift"),"NOT ASSIGNED"),startOperator=Objects.toString(startAssignment.get("operatorName"),"NOT ASSIGNED");var entity=new ProductionRun(r.sfKey(),r.articleCode(),r.componentName(),r.machine(),startOperator,r.secondOperator(),startShift,r.startAt(),auth.getName());entity.setPlannedLengthMeters(r.plannedLengthMeters());entity.setPlannedQuantity(r.plannedQuantity());entity.setFolderSize(r.folderSize());entity.setSharedSessionId(UUID.randomUUID().toString());var saved=runs.save(entity);
  if(r.linkedShortageIds()!=null&&!r.linkedShortageIds().isEmpty()) linkShortagesIntoSession(saved,r.linkedShortageIds());
  return ResponseEntity.status(HttpStatus.CREATED).body(saved);
 }
 @PostMapping("/runs/{id}/complete") @Transactional public ResponseEntity<?> complete(@PathVariable Long id,@Valid @RequestBody CompleteRequest r,Authentication auth){
  var run=runs.findById(id).orElse(null);if(run==null)return ResponseEntity.notFound().build();
  try{List<ProductionRun> group=run.getSharedSessionId()==null?List.of(run):runs.findBySharedSessionId(run.getSharedSessionId());if(group.isEmpty())group=List.of(run);for(ProductionRun item:group){if(!"IN_PROGRESS".equals(item.getStatus()))throw new IllegalStateException("A linked production record is no longer in progress. Refresh and review the session.");}Map<String,Object> endAssignment=resolveAssignment(run.getMachine(),r.endAt());String completionOperator=Objects.toString(endAssignment.get("operatorName"),"NOT ASSIGNED"),completionShift=Objects.toString(endAssignment.get("shift"),"NOT ASSIGNED");for(ProductionRun item:group){Double itemLength=item.getId().equals(run.getId())?r.totalLength():item.getPlannedLengthMeters();item.complete(r.endAt(),item.getId().equals(run.getId())?r.quantity():null,itemLength,r.remarks(),completionOperator,r.quantityBreakdownJson(),auth.getName());item.setCompletionShiftName(completionShift);}runs.saveAll(group);
   Set<Long> completedShortageIds=new LinkedHashSet<>();
   for(ProductionRun completedItem:group){
    java.util.regex.Matcher sm=java.util.regex.Pattern.compile("_SUPP-(\\d+)$").matcher(Objects.toString(completedItem.getSfKey(),""));
    if(sm.find()&&!String.valueOf(completedItem.getComponentName()).startsWith("CUTTING: "))completedShortageIds.add(Long.valueOf(sm.group(1)));
   }
   for(Long shortageId:completedShortageIds){
    ShortageRecord parent=shortageRecords.findById(shortageId).orElse(null);if(parent==null)continue;
    ProductionRun source=null;try{source=runs.findById(Long.valueOf(parent.getSourceRunKey())).orElse(null);}catch(Exception ignored){}
    if(source==null)continue;String[] sourceBits=Objects.toString(source.getSfKey(),"").split("_");String dateToken=sourceBits.length>1?sourceBits[1]:"";
    java.util.regex.Matcher sourcePlan=java.util.regex.Pattern.compile("(?:^|_)PLAN-([^_]+)").matcher(source.getSfKey());java.util.regex.Matcher sourceSl=java.util.regex.Pattern.compile("(?:^|_)SL-([^_]+)").matcher(source.getSfKey());String pNo=sourcePlan.find()?sourcePlan.group(1):"",sNo=sourceSl.find()?sourceSl.group(1):"";
    List<PlanningRecord> sourcePlans=plans.findByPlanDateAndArticleCodeOrderByPlanNoAscSlNoAscSizeAsc(java.time.LocalDate.parse(dateToken),parent.getArticleCode()).stream().filter(x->pNo.isBlank()||x.getPlanNo().equalsIgnoreCase(pNo)).filter(x->sNo.isBlank()||x.getSlNo().equalsIgnoreCase(sNo)).toList();
    String article=sourcePlans.isEmpty()?"":sourcePlans.get(0).getArticle();Set<String> required=new LinkedHashSet<>();
    for(MasterDataRow mr:master.findByCategoryOrderBySourceSheetAscSourceRowAsc("ARTICLE_CUT_PARTS")){Map<String,String> md;try{md=mapper.readValue(mr.getRowData(),new TypeReference<Map<String,String>>(){});}catch(com.fasterxml.jackson.core.JsonProcessingException parseError){throw new IllegalArgumentException("Unable to read ARTICLE_CUT_PARTS Master Data row "+mr.getId()+": "+parseError.getOriginalMessage(),parseError);}if(article.equalsIgnoreCase(Objects.toString(md.get("article"),""))&&parent.getCuttingPart().equalsIgnoreCase(Objects.toString(md.get("cuttingParts"),"")))for(int i=1;i<=7;i++){String part=Objects.toString(md.get("sfPart"+i),"").trim();if(!part.isBlank())required.add(part);}}
    String token="_SUPP-"+shortageId;List<ProductionRun> all=runs.findAll();boolean allDone=!required.isEmpty()&&required.stream().allMatch(part->all.stream().anyMatch(x->x.getArticleCode().equals(parent.getArticleCode())&&x.getComponentName().equalsIgnoreCase(part)&&Objects.toString(x.getSfKey(),"").contains(token)&&"COMPLETED".equals(x.getStatus())));
    if(allDone){parent.markFalzoniCompleted();shortageRecords.save(parent);}
   }
   if(String.valueOf(run.getComponentName()).startsWith("CUTTING: ")){
    recordCuttingDifferences(run,r.quantityBreakdownJson());
   }
   return ResponseEntity.ok(Map.of("message","Production session completed.","completedRuns",group));}
  catch(IllegalArgumentException|IllegalStateException ex){return ResponseEntity.badRequest().body(Map.of("error",ex.getMessage()));}
 }

 @org.springframework.web.bind.annotation.DeleteMapping("/runs/{id}")
 @Transactional
 public ResponseEntity<?> deleteProductionEntry(@PathVariable Long id,Authentication auth){
  if(auth==null)return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
  boolean isAdmin=auth.getAuthorities().stream().anyMatch(a->"ROLE_ADMIN".equals(a.getAuthority()));
  if(!isAdmin)return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error","Only administrators can delete production entries."));
  ProductionRun run=runs.findById(id).orElse(null);if(run==null)return ResponseEntity.notFound().build();
  runs.delete(run);
  return ResponseEntity.ok(Map.of("message","Production entry deleted. Related shortage/excess inventory records were not deleted."));
 }
 private List<Map<String,Object>> findEligibleShortages(String baseArticleCode,String baseComponent,String baseFolder,String currentPlanningDate,String currentPlanNo,String currentSlNo)throws Exception{
  List<Map<String,Object>> result=new ArrayList<>();
  List<ShortageRecord> open=shortageRecords.findByStatusNotInOrderByCreatedAtAsc(List.of("RESOLVED","DELETED"));
  String requestedArticle=normalizePlanPrefixedArticle(baseArticleCode);
  for(ShortageRecord shortage:open){
   // A27: Plan prefixes (P1_, P2_, etc.) identify planning buckets, not a different physical article.
   if(!normalizePlanPrefixedArticle(shortage.getArticleCode()).equalsIgnoreCase(requestedArticle))continue;
   if(shortage.getRemainingShortage()<=0.000001||!("PENDING".equals(shortage.getStatus())||"AWAITING_FALZONI".equals(shortage.getStatus())))continue;
   ProductionRun source=null;try{source=runs.findById(Long.valueOf(shortage.getSourceRunKey())).orElse(null);}catch(Exception ignored){}
   if(source==null||!Objects.toString(source.getComponentName(),"").startsWith("CUTTING: "))continue;
   String[] bits=Objects.toString(source.getSfKey(),"").split("_");if(bits.length<3)continue;
   String dateToken=bits[1];java.time.LocalDate planDate;try{planDate=java.time.LocalDate.parse(dateToken);}catch(Exception ex){continue;}
   java.util.regex.Matcher pm=java.util.regex.Pattern.compile("(?:^|_)PLAN-([^_]+)").matcher(source.getSfKey());
   java.util.regex.Matcher sm=java.util.regex.Pattern.compile("(?:^|_)SL-([^_]+)").matcher(source.getSfKey());
   String planNo=pm.find()?pm.group(1):"",slNo=sm.find()?sm.group(1):"";
   // A shortage generated by the exact production identity currently being started is its own shortage, not an external link.
   boolean sameProductionDate=dateToken.equalsIgnoreCase(Objects.toString(currentPlanningDate,""));
   boolean samePlan=planNo.equalsIgnoreCase(Objects.toString(currentPlanNo,""));
   boolean sameSl=slNo.equalsIgnoreCase(Objects.toString(currentSlNo,""));
   // A23: only the shortage belonging to this exact Article + SF Part + date + Plan + SL is excluded.
   if(sameProductionDate&&samePlan&&sameSl) continue;
   List<PlanningRecord> planRows=plans.findByPlanDateAndArticleCodeOrderByPlanNoAscSlNoAscSizeAsc(planDate,shortage.getArticleCode()).stream().filter(x->planNo.isBlank()||x.getPlanNo().equalsIgnoreCase(planNo)).filter(x->slNo.isBlank()||x.getSlNo().equalsIgnoreCase(slNo)).toList();
   if(planRows.isEmpty())continue;String article=planRows.get(0).getArticle();String cuttingPart=Objects.toString(source.getComponentName(),"").substring("CUTTING: ".length()).trim();
   Map<String,Map<String,String>> eligibleParts=new LinkedHashMap<>();Set<String> requiredParts=new LinkedHashSet<>();double totalLengthMeters=0;String size=shortage.getSizeSide().length()>1?shortage.getSizeSide().substring(0,shortage.getSizeSide().length()-1):shortage.getSizeSide();String side=shortage.getSizeSide().substring(shortage.getSizeSide().length()-1).toUpperCase(Locale.ROOT);
   for(MasterDataRow mr:master.findByCategoryOrderBySourceSheetAscSourceRowAsc("ARTICLE_CUT_PARTS")){
    Map<String,String> md=mapper.readValue(mr.getRowData(),new TypeReference<Map<String,String>>(){});
    if(!article.equalsIgnoreCase(Objects.toString(md.get("article"),""))||!cuttingPart.equalsIgnoreCase(Objects.toString(md.get("cuttingParts"),"")))continue;
    for(int i=1;i<=7;i++){
     String part=Objects.toString(md.get("sfPart"+i),"").trim();if(part.isBlank())continue;requiredParts.add(part.toUpperCase(Locale.ROOT));
     String in=Objects.toString(md.get("sfPart"+i+"FolderIn"),""),out=Objects.toString(md.get("sfPart"+i+"FolderOut"),"");String folder=in.isBlank()||out.isBlank()?"":in+" × "+out;
     double mm=parseNonNegative(md.get("length"+size+side));if(mm<=0)continue;
     double partLength=Math.round(shortage.getRemainingShortage()*mm/1000.0*100.0)/100.0;eligibleParts.put(part.toUpperCase(Locale.ROOT),Map.of("name",part,"folderSize",folder,"plannedLengthMeters",Double.toString(partLength)));totalLengthMeters+=partLength;
    }
   }
   if(!requiredParts.contains(baseComponent.toUpperCase(Locale.ROOT)))continue;
   if(eligibleParts.isEmpty()||eligibleParts.size()!=requiredParts.size())continue;
   Map<String,Object> item=new LinkedHashMap<>();item.put("id",shortage.getId());item.put("planningDate",planDate.toString());item.put("articleCode",shortage.getArticleCode());item.put("article",article);item.put("planNo",planNo);item.put("slNo",slNo);item.put("cuttingPart",cuttingPart);item.put("sizeSide",shortage.getSizeSide());item.put("remainingShortage",shortage.getRemainingShortage());item.put("eligibleSfParts",new ArrayList<>(eligibleParts.values()));totalLengthMeters=eligibleParts.values().stream().mapToDouble(v->parseNonNegative(v.get("plannedLengthMeters"))).sum();item.put("plannedLengthMeters",Math.round(totalLengthMeters*100.0)/100.0);result.add(item);
  }
  return result;
 }
 private String normalizePlanPrefixedArticle(String value){return Objects.toString(value,"").trim().replaceFirst("(?i)^P\\d+_","").toUpperCase(Locale.ROOT);}
 private double parseNonNegative(String value){try{return Math.max(0,Double.parseDouble(Objects.toString(value,"0").replace(",","").trim()));}catch(Exception ex){return 0;}}
 private String normFolder(String value){return Objects.toString(value,"").trim().toUpperCase(Locale.ROOT).replace("×","X").replaceAll("\\s+"," ").replaceAll("\\s*X\\s*","X").replaceAll("\\s*MM$","").trim();}
 private void linkShortagesIntoSession(ProductionRun base,List<Long> ids){
  List<Map<String,Object>> eligible;
  String baseKey=Objects.toString(base.getSfKey(),"");String[] baseBits=baseKey.split("_");String baseDate=baseBits.length>0?baseBits[0]:"";
  java.util.regex.Matcher basePlanMatcher=java.util.regex.Pattern.compile("(?:^|_)PLAN-([^_]+)").matcher(baseKey);
  java.util.regex.Matcher baseSlMatcher=java.util.regex.Pattern.compile("(?:^|_)SL-([^_]+)").matcher(baseKey);
  String basePlan=basePlanMatcher.find()?basePlanMatcher.group(1):"",baseSl=baseSlMatcher.find()?baseSlMatcher.group(1):"";
  try{eligible=findEligibleShortages(base.getArticleCode(),base.getComponentName(),base.getFolderSize(),baseDate,basePlan,baseSl);}catch(Exception ex){throw new IllegalArgumentException("Could not validate eligible shortage links: "+ex.getMessage(),ex);}
  Map<Long,Map<String,Object>> byId=new HashMap<>();for(Map<String,Object> item:eligible)byId.put(((Number)item.get("id")).longValue(),item);
  for(Long id:new LinkedHashSet<>(ids)){
   Map<String,Object> item=byId.get(id);if(item==null)throw new IllegalArgumentException("Shortage #"+id+" is no longer eligible for this Falzoni session. Refresh and try again.");
   ShortageRecord shortage=shortageRecords.findById(id).orElseThrow(()->new IllegalArgumentException("Shortage #"+id+" no longer exists."));
   String date=Objects.toString(item.get("planningDate")),plan=Objects.toString(item.get("planNo")),sl=Objects.toString(item.get("slNo")),articleCode=Objects.toString(item.get("articleCode")),cut=Objects.toString(item.get("cuttingPart"));
   @SuppressWarnings("unchecked") List<Map<String,String>> parts=(List<Map<String,String>>)item.get("eligibleSfParts");
   for(Map<String,String> partInfo:parts){
    String part=Objects.toString(partInfo.get("name"),"");
    String key=String.join("_",List.of(date,plan.isBlank()?"":"PLAN-"+plan,sl.isBlank()?"":"SL-"+sl,articleCode,cut,part,base.getShift(),"SUPP-"+id)).replaceAll("__+","_").replaceAll("[^A-Za-z0-9_-]","-");
    if(runs.existsBySfKey(key))throw new IllegalArgumentException("A linked supplementary record already exists for shortage #"+id+" and SF Part "+part+".");
    double length=parseNonNegative(partInfo.get("plannedLengthMeters"));
    ProductionRun linked=new ProductionRun(key,articleCode,part,base.getMachine(),base.getOperatorName(),base.getSecondOperator(),base.getShift(),base.getStartAt(),base.getStartedBy());linked.setPlannedLengthMeters(length);linked.setFolderSize(Objects.toString(partInfo.get("folderSize"),base.getFolderSize()));linked.setSharedSessionId(base.getSharedSessionId());runs.save(linked);
   }
   shortage.markFalzoniStarted();shortageRecords.save(shortage);
  }
 }
 private void recordCuttingDifferences(ProductionRun run,String breakdownJson){
  if(breakdownJson==null||breakdownJson.isBlank())return;
  String sourceKey=String.valueOf(run.getId());
  if(shortageRecords.existsBySourceRunKey(sourceKey)||excessStocks.existsBySourceRunKey(sourceKey))return;
  Map<String,Object> actualRaw;
  try{actualRaw=mapper.readValue(breakdownJson,new TypeReference<Map<String,Object>>(){});}catch(Exception ex){throw new IllegalArgumentException("Unable to read size-wise cutting quantities: "+ex.getMessage());}
  String cuttingPart=run.getComponentName().substring("CUTTING: ".length()).trim();
  java.util.regex.Matcher supplementary=java.util.regex.Pattern.compile("_SUPP-(\\d+)$").matcher(Objects.toString(run.getSfKey(),""));
  if(supplementary.find()){
   Long shortageId=Long.valueOf(supplementary.group(1));
   ShortageRecord parent=shortageRecords.findById(shortageId).orElseThrow(()->new IllegalArgumentException("The supplementary shortage record no longer exists."));
   String sizeSide=parent.getSizeSide();double required=parent.getRemainingShortage();Object raw=actualRaw.get(sizeSide);double actual=0;
   try{actual=raw instanceof Number n?n.doubleValue():Double.parseDouble(Objects.toString(raw,"0"));}catch(Exception ignored){}
   if(actual<0)throw new IllegalArgumentException("Actual cutting quantity cannot be negative.");
   parent.closeForNextCycle();shortageRecords.save(parent);
   if(actual>required+0.000001)excessStocks.save(new ExcessStock(run.getArticleCode(),cuttingPart,sizeSide,actual-required,sourceKey));
   else if(actual<required-0.000001)shortageRecords.save(new ShortageRecord(run.getArticleCode(),cuttingPart,sizeSide,required-actual,sourceKey));
   return;
  }
  String[] keyParts=run.getSfKey().split("_");
  if(keyParts.length<4||!"CUT".equals(keyParts[0]))return;
  java.time.LocalDate planDate=java.time.LocalDate.parse(keyParts[1]);
  List<PlanningRecord> rows=plans.findByPlanDateAndArticleCodeOrderByPlanNoAscSlNoAscSizeAsc(planDate,run.getArticleCode());
  java.util.regex.Matcher pToken=java.util.regex.Pattern.compile("(?:^|_)PLAN-([^_]+)").matcher(Objects.toString(run.getSfKey(),""));
  java.util.regex.Matcher sToken=java.util.regex.Pattern.compile("(?:^|_)SL-([^_]+)").matcher(Objects.toString(run.getSfKey(),""));
  String pNo=pToken.find()?pToken.group(1):null,sNo=sToken.find()?sToken.group(1):null;
  if(pNo!=null)rows=rows.stream().filter(p->p.getPlanNo().equalsIgnoreCase(pNo)).toList();
  if(sNo!=null)rows=rows.stream().filter(p->p.getSlNo().equalsIgnoreCase(sNo)).toList();
  Map<String,Double> plannedBySize=new LinkedHashMap<>();
  for(PlanningRecord row:rows){
   String mat=Objects.toString(row.getMatNo(),"").trim().toUpperCase(Locale.ROOT);String side=mat.endsWith("R")?"R":mat.endsWith("L")?"L":"";String size=Objects.toString(row.getSize(),"").trim();
   if(size.isBlank()||side.isBlank())continue;double pc=0;try{pc=Double.parseDouble(Objects.toString(row.getPc(),"0").replace(",","").trim());}catch(Exception ignored){}plannedBySize.merge(size+side,pc,Double::sum);
  }
  for(var entry:plannedBySize.entrySet()){
   Object value=actualRaw.get(entry.getKey());double actual=0;try{actual=value instanceof Number n?n.doubleValue():Double.parseDouble(Objects.toString(value,"0"));}catch(Exception ignored){}
   double delta=actual-entry.getValue();if(delta>0.000001)excessStocks.save(new ExcessStock(run.getArticleCode(),cuttingPart,entry.getKey(),delta,sourceKey));else if(delta< -0.000001)shortageRecords.save(new ShortageRecord(run.getArticleCode(),cuttingPart,entry.getKey(),-delta,sourceKey));
  }
 }
}
