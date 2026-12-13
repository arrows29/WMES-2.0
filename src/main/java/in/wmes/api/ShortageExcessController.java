package in.wmes.api;

import in.wmes.domain.*;
import in.wmes.repo.ExcessAllocationRepository;
import in.wmes.repo.*;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import java.util.*; import java.time.LocalDate; import com.fasterxml.jackson.core.type.TypeReference; import com.fasterxml.jackson.databind.ObjectMapper; import in.wmes.domain.PlanningRecord;

@RestController @RequestMapping("/api/shortage-excess")
public class ShortageExcessController {
 private final ExcessStockRepository excess; private final ShortageRecordRepository shortages; private final SizeCompatibilityRepository compatibility; private final ProductionRunRepository runs; private final PlanningRecordRepository plans; private final MasterDataRowRepository masterData; private final ObjectMapper mapper; private final ExcessAllocationRepository allocations;
 public ShortageExcessController(ExcessStockRepository e,ShortageRecordRepository s,SizeCompatibilityRepository c,ProductionRunRepository r,PlanningRecordRepository p,MasterDataRowRepository md,ObjectMapper o,ExcessAllocationRepository allocations){excess=e;shortages=s;compatibility=c;runs=r;plans=p;masterData=md;mapper=o;this.allocations=allocations;}
 public record DifferenceLine(@NotBlank String sizeSide,@NotNull @Min(0) Double planned,@NotNull @Min(0) Double actual){}
 public record DifferenceRequest(@NotBlank String articleCode,@NotBlank String cuttingPart,@NotEmpty List<@Valid DifferenceLine> lines,String sourceRunKey){}
 public record CompatibilityRequest(@NotBlank String sourceSizeSide,@NotBlank String targetSizeSide,@DecimalMin("0.000001") double conversionRatio){}
 public record AllocationRequest(@NotNull Long shortageId,@NotNull Long excessStockId,@DecimalMin("0.000001") double sourceQuantity){}
 public record SupplementaryCutRequest(@NotNull @DecimalMin("0.000001") double acceptedQuantity){}
 private record InventoryMeta(LocalDate date,String planNo,String slNo){}
 @PostMapping("/sync-completed-cutting") @Transactional public ResponseEntity<?> syncCompletedCutting(Authentication auth){
  if(auth==null)return ResponseEntity.status(401).build();
  int shortagesCreated=0,excessCreated=0,checked=0;
  for(ProductionRun run:runs.findByStatusOrderByStartAtDesc("COMPLETED")){
   if(!Objects.toString(run.getComponentName(),"").startsWith("CUTTING: ")||Objects.toString(run.getSfKey(),"").contains("_SUPP-")||run.getQuantityBreakdownJson()==null||run.getQuantityBreakdownJson().isBlank())continue;
   String source=String.valueOf(run.getId());
   if(shortages.existsBySourceRunKey(source)||excess.existsBySourceRunKey(source))continue;
   String[] kp=Objects.toString(run.getSfKey(),"").split("_");if(kp.length<4||!"CUT".equals(kp[0]))continue;
   LocalDate date;try{date=LocalDate.parse(kp[1]);}catch(Exception ex){continue;}
   List<PlanningRecord> rows=plans.findByPlanDateAndArticleCodeOrderByPlanNoAscSlNoAscSizeAsc(date,run.getArticleCode());
   java.util.regex.Matcher planToken=java.util.regex.Pattern.compile("(?:^|_)PLAN-([^_]+)").matcher(Objects.toString(run.getSfKey(),""));
   java.util.regex.Matcher slToken=java.util.regex.Pattern.compile("(?:^|_)SL-([^_]+)").matcher(Objects.toString(run.getSfKey(),""));
   String selectedPlan=planToken.find()?planToken.group(1):null, selectedSl=slToken.find()?slToken.group(1):null;
   if(selectedPlan!=null)rows=rows.stream().filter(row->Objects.toString(row.getPlanNo(),"").equalsIgnoreCase(selectedPlan)).toList();
   if(selectedSl!=null)rows=rows.stream().filter(row->Objects.toString(row.getSlNo(),"").equalsIgnoreCase(selectedSl)).toList();
   Map<String,Double> planned=new LinkedHashMap<>();
   for(PlanningRecord row:rows){String mat=Objects.toString(row.getMatNo(),"").trim().toUpperCase(Locale.ROOT);String side=mat.endsWith("R")?"R":mat.endsWith("L")?"L":"";String size=Objects.toString(row.getSize(),"").trim();if(side.isBlank()||size.isBlank())continue;double q=0;try{q=Double.parseDouble(Objects.toString(row.getPc(),"0").replace(",","").trim());}catch(Exception ignored){}planned.merge(size+side,q,Double::sum);}
   Map<String,Object> actual;try{actual=mapper.readValue(run.getQuantityBreakdownJson(),new TypeReference<Map<String,Object>>(){});}catch(Exception ex){continue;}
   String cp=run.getComponentName().substring("CUTTING: ".length()).trim();
   for(var e:planned.entrySet()){Object raw=actual.get(e.getKey());double a=0;try{a=raw instanceof Number n?n.doubleValue():Double.parseDouble(Objects.toString(raw,"0"));}catch(Exception ignored){}double delta=a-e.getValue();if(delta>0.000001){excess.save(new ExcessStock(run.getArticleCode(),cp,e.getKey(),delta,source,metaForRun(run).date(),metaForRun(run).planNo(),metaForRun(run).slNo()));excessCreated++;}else if(delta< -0.000001){shortages.save(new ShortageRecord(run.getArticleCode(),cp,e.getKey(),-delta,source,metaForRun(run).date(),metaForRun(run).planNo(),metaForRun(run).slNo()));shortagesCreated++;}}
   checked++;
  }
  return ResponseEntity.ok(Map.of("message","Completed Cutting records checked and inventory differences synchronized.","cuttingRunsChecked",checked,"shortagesCreated",shortagesCreated,"excessCreated",excessCreated));
 }
 @GetMapping("/excess") public List<Map<String,Object>> excess(){return excess.findByAvailableQuantityGreaterThanOrderByCreatedAtAsc(0.000001).stream().map(this::excessView).toList();}
 @GetMapping("/shortages") public List<Map<String,Object>> shortages(@RequestParam(required=false) String articleCode){return (articleCode==null?shortages.findByStatusNotInOrderByCreatedAtAsc(List.of("RESOLVED","DELETED")):shortages.findByArticleCodeAndStatusNotInOrderByCreatedAtAsc(articleCode,List.of("RESOLVED","DELETED"))).stream().map(this::shortageView).toList();}
 @GetMapping("/shortages/all") public List<Map<String,Object>> allShortages(){return shortages.findAll().stream().filter(x->!"DELETED".equalsIgnoreCase(x.getStatus())).sorted(Comparator.comparing(ShortageRecord::getCreatedAt,Comparator.nullsLast(Comparator.naturalOrder()))).map(this::shortageView).toList();}
 @GetMapping("/excess/history") public List<Map<String,Object>> excessHistory(){return excess.findAll().stream().filter(x->x.getAvailableQuantity()<=0.000001 && !"DELETED".equalsIgnoreCase(x.getStatus())).map(this::excessView).toList();}
 @GetMapping("/shortages/history") public List<Map<String,Object>> shortageHistory(){return shortages.findAll().stream().filter(x->x.getRemainingShortage()<=0.000001&&!"DELETED".equals(x.getStatus())).map(this::shortageView).toList();}
 private InventoryMeta metaForRun(ProductionRun run){if(run==null)return new InventoryMeta(null,null,null);String key=Objects.toString(run.getSfKey(),"");String[] parts=key.split("_");LocalDate date=null;try{if(parts.length>1)date=LocalDate.parse(parts[1]);}catch(Exception ignored){}java.util.regex.Matcher pm=java.util.regex.Pattern.compile("(?:^|_)PLAN-([^_]+)").matcher(key);java.util.regex.Matcher sm=java.util.regex.Pattern.compile("(?:^|_)SL-([^_]+)").matcher(key);return new InventoryMeta(date,pm.find()?pm.group(1):null,sm.find()?sm.group(1):null);}
 private InventoryMeta metaForSource(String source,LocalDate date,String plan,String sl){if(date!=null||plan!=null||sl!=null)return new InventoryMeta(date,plan,sl);try{ProductionRun run=runs.findById(Long.valueOf(Objects.toString(source,"").trim())).orElse(null);return metaForRun(run);}catch(Exception ignored){return new InventoryMeta(null,null,null);}}
 private Map<String,Object> excessView(ExcessStock x){InventoryMeta m=metaForSource(x.getSourceRunKey(),x.getPlanDate(),x.getPlanNo(),x.getSlNo());Map<String,Object> v=new LinkedHashMap<>();v.put("id",x.getId());v.put("articleCode",x.getArticleCode());v.put("cuttingPart",x.getCuttingPart());v.put("sizeSide",x.getSizeSide());v.put("generatedQuantity",x.getGeneratedQuantity());v.put("availableQuantity",x.getAvailableQuantity());v.put("status",x.getStatus());v.put("sourceRunKey",x.getSourceRunKey());v.put("planDate",m.date());v.put("planNo",m.planNo());v.put("slNo",m.slNo());return v;}
 private Map<String,Object> shortageView(ShortageRecord x){InventoryMeta m=metaForSource(x.getSourceRunKey(),x.getPlanDate(),x.getPlanNo(),x.getSlNo());Map<String,Object> v=new LinkedHashMap<>();v.put("id",x.getId());v.put("articleCode",x.getArticleCode());v.put("cuttingPart",x.getCuttingPart());v.put("sizeSide",x.getSizeSide());v.put("originalShortage",x.getOriginalShortage());v.put("remainingShortage",x.getRemainingShortage());v.put("status",x.getStatus());v.put("sourceRunKey",x.getSourceRunKey());v.put("planDate",m.date());v.put("planNo",m.planNo());v.put("slNo",m.slNo());return v;}
 @GetMapping("/compatibility") public List<SizeCompatibility> compatibility(){return compatibility.findByActiveTrueOrderBySourceSizeSideAscTargetSizeSideAsc();}
 @DeleteMapping("/excess/{id}") @Transactional public ResponseEntity<?> deleteExcess(@PathVariable Long id,Authentication auth){
  if(!admin(auth))return forbidden();
  ExcessStock item=excess.findById(id).orElse(null);if(item==null)return ResponseEntity.notFound().build();
  if(Math.abs(item.getGeneratedQuantity()-item.getAvailableQuantity())>0.000001)return ResponseEntity.badRequest().body(Map.of("error","This excess record has already been allocated or partially used. It cannot be deleted safely."));
  item.markDeleted();excess.save(item);return ResponseEntity.ok(Map.of("message","Excess inventory record deleted. Its source is suppressed so synchronization will not recreate it."));
 }
 @DeleteMapping("/shortages/{id}") @Transactional public ResponseEntity<?> deleteShortage(@PathVariable Long id,Authentication auth){
  if(!admin(auth))return forbidden();
  ShortageRecord item=shortages.findById(id).orElse(null);if(item==null)return ResponseEntity.notFound().build();
  if(!"PENDING".equals(item.getStatus())||Math.abs(item.getOriginalShortage()-item.getRemainingShortage())>0.000001)return ResponseEntity.badRequest().body(Map.of("error","This shortage has already been allocated or supplementary production has started. It cannot be deleted safely."));
  item.markDeleted();shortages.save(item);return ResponseEntity.ok(Map.of("message","Shortage record deleted. Its source is suppressed so synchronization will not recreate it."));
 }
 @DeleteMapping("/excess/{id}/history") @Transactional public ResponseEntity<?> deleteExcessHistory(@PathVariable Long id,Authentication auth){if(!admin(auth))return forbidden();ExcessStock item=excess.findById(id).orElse(null);if(item==null)return ResponseEntity.notFound().build();if(item.getAvailableQuantity()>0.000001)return ResponseEntity.badRequest().body(Map.of("error","Only fully allocated excess history records can be deleted here."));excess.delete(item);return ResponseEntity.ok(Map.of("message","Excess history record deleted."));}
 @DeleteMapping("/shortages/{id}/history") @Transactional public ResponseEntity<?> deleteShortageHistory(@PathVariable Long id,Authentication auth){if(!admin(auth))return forbidden();ShortageRecord item=shortages.findById(id).orElse(null);if(item==null)return ResponseEntity.notFound().build();if(item.getRemainingShortage()>0.000001||!"RESOLVED".equals(item.getStatus()))return ResponseEntity.badRequest().body(Map.of("error","Only resolved shortage history records can be deleted here."));shortages.delete(item);return ResponseEntity.ok(Map.of("message","Shortage history record deleted."));}
 @PostMapping("/compatibility") @Transactional public ResponseEntity<?> addCompatibility(@Valid @RequestBody CompatibilityRequest r,Authentication auth){if(!admin(auth))return forbidden();String src=norm(r.sourceSizeSide()),dst=norm(r.targetSizeSide());if(src.equals(dst))return ResponseEntity.badRequest().body(Map.of("error","Source and target size must be different."));var existing=compatibility.findBySourceSizeSideIgnoreCaseAndTargetSizeSideIgnoreCaseAndActiveTrue(src,dst);if(existing.isPresent())return ResponseEntity.status(409).body(Map.of("error","This compatibility rule already exists."));return ResponseEntity.ok(compatibility.save(new SizeCompatibility(src,dst,r.conversionRatio())));}
 @PostMapping("/record-cutting-difference") @Transactional public ResponseEntity<?> recordDifference(@Valid @RequestBody DifferenceRequest r,Authentication auth){if(auth==null)return ResponseEntity.status(401).build();if(r.sourceRunKey()!=null&&(!r.sourceRunKey().isBlank())&&(shortages.existsBySourceRunKey(r.sourceRunKey())||excess.existsBySourceRunKey(r.sourceRunKey())))return ResponseEntity.ok(Map.of("message","Differences for this production run were already recorded.","records",List.of()));List<Map<String,Object>> created=new ArrayList<>();InventoryMeta dm=metaForSource(r.sourceRunKey(),null,null,null);for(DifferenceLine l:r.lines()){double delta=l.actual()-l.planned();if(delta>0.000001){ExcessStock x=excess.save(new ExcessStock(r.articleCode(),r.cuttingPart(),norm(l.sizeSide()),delta,r.sourceRunKey(),dm.date(),dm.planNo(),dm.slNo()));created.add(Map.of("type","EXCESS","id",x.getId(),"sizeSide",x.getSizeSide(),"quantity",delta));}else if(delta< -0.000001){ShortageRecord s=shortages.save(new ShortageRecord(r.articleCode(),r.cuttingPart(),norm(l.sizeSide()),-delta,r.sourceRunKey(),dm.date(),dm.planNo(),dm.slNo()));created.add(Map.of("type","SHORTAGE","id",s.getId(),"sizeSide",s.getSizeSide(),"quantity",-delta));}}return ResponseEntity.ok(Map.of("message","Cutting differences recorded.","records",created));}
 @GetMapping("/shortages/{id}/eligible-excess")
 public ResponseEntity<?> eligibleExcess(@PathVariable Long id,Authentication auth){
  if(auth==null)return ResponseEntity.status(401).build();
  var s=shortages.findById(id).orElse(null);if(s==null)return ResponseEntity.notFound().build();
  if(!"PENDING".equals(s.getStatus()))return ResponseEntity.badRequest().body(Map.of("error","This shortage is not open for excess allocation."));
  List<Map<String,Object>> options=new ArrayList<>(),excluded=new ArrayList<>();
  for(var e:excess.findByAvailableQuantityGreaterThanOrderByCreatedAtAsc(0.000001)){
   double ratio=1.0;
   String reason=allocationBlockReason(s,e);
   if(reason!=null){
    Map<String,Object> blocked=new LinkedHashMap<>();blocked.put("articleCode",e.getArticleCode());blocked.put("cuttingPart",e.getCuttingPart());blocked.put("sourceSizeSide",e.getSizeSide());blocked.put("availableQuantity",e.getAvailableQuantity());blocked.put("reason",reason);excluded.add(blocked);continue;
   }
   double maxSource=Math.min(e.getAvailableQuantity(),s.getRemainingShortage()/ratio);
   if(maxSource<=0.000001)continue;
   Map<String,Object> item=new LinkedHashMap<>();item.put("id",e.getId());item.put("articleCode",e.getArticleCode());item.put("cuttingPart",e.getCuttingPart());item.put("sourceSizeSide",e.getSizeSide());item.put("availableQuantity",e.getAvailableQuantity());item.put("conversionRatio",ratio);item.put("maxSourceQuantity",maxSource);item.put("maxCoveredQuantity",maxSource*ratio);options.add(item);
  }
  return ResponseEntity.ok(Map.of("shortageId",id,"requiredArticle",s.getArticleCode(),"cuttingPart",s.getCuttingPart(),"targetSizeSide",s.getSizeSide(),"remainingShortage",s.getRemainingShortage(),"options",options,"excludedOptions",excluded));
 }
 @PostMapping("/allocate") @Transactional public ResponseEntity<?> allocate(@Valid @RequestBody AllocationRequest r,Authentication auth){if(auth==null)return ResponseEntity.status(401).build();var s=shortages.findById(r.shortageId()).orElse(null);var e=excess.findById(r.excessStockId()).orElse(null);if(s==null||e==null)return ResponseEntity.notFound().build();if(!"PENDING".equals(s.getStatus()))return ResponseEntity.badRequest().body(Map.of("error","This shortage is not open for excess allocation."));if(r.sourceQuantity()>e.getAvailableQuantity()+0.000001)return ResponseEntity.badRequest().body(Map.of("error","Selected quantity exceeds available excess stock."));double ratio=1.0;String blocked=allocationBlockReason(s,e);if(blocked!=null)return ResponseEntity.badRequest().body(Map.of("error",blocked));double targetQty=r.sourceQuantity()*ratio;if(targetQty>s.getRemainingShortage()+0.000001)return ResponseEntity.badRequest().body(Map.of("error","Converted quantity exceeds the remaining shortage. Reduce the selected excess quantity."));e.allocate(r.sourceQuantity());s.reduce(targetQty);excess.save(e);shortages.save(s);allocations.save(new ExcessAllocation(s.getId(),e.getId(),r.sourceQuantity(),targetQty));return ResponseEntity.ok(Map.of("message","Excess allocated and reserved successfully.","sourceQuantity",r.sourceQuantity(),"conversionRatio",ratio,"coveredShortageQuantity",targetQty,"remainingShortage",s.getRemainingShortage(),"shortageStatus",s.getStatus(),"excessAvailable",e.getAvailableQuantity()));}
 @PostMapping("/shortages/{id}/supplementary-falzoni-start") @Transactional public ResponseEntity<?> supplementaryFalzoniStart(@PathVariable Long id,Authentication auth){if(auth==null)return ResponseEntity.status(401).build();var s=shortages.findById(id).orElse(null);if(s==null)return ResponseEntity.notFound().build();try{s.markFalzoniStarted();shortages.save(s);return ResponseEntity.ok(Map.of("message","Supplementary Falzoni production started.","status",s.getStatus()));}catch(IllegalStateException ex){return ResponseEntity.badRequest().body(Map.of("error",ex.getMessage()));}}
 @PostMapping("/shortages/{id}/supplementary-falzoni-complete") @Transactional public ResponseEntity<?> supplementaryFalzoniComplete(@PathVariable Long id,Authentication auth){if(auth==null)return ResponseEntity.status(401).build();var s=shortages.findById(id).orElse(null);if(s==null)return ResponseEntity.notFound().build();try{s.markFalzoniCompleted();shortages.save(s);return ResponseEntity.ok(Map.of("message","Supplementary Falzoni requirement marked complete. Cutting can now be recorded.","status",s.getStatus()));}catch(IllegalStateException ex){return ResponseEntity.badRequest().body(Map.of("error",ex.getMessage()));}}
 @PostMapping("/shortages/{id}/supplementary-cutting") @Transactional public ResponseEntity<?> supplementaryCutting(@PathVariable Long id,@Valid @RequestBody SupplementaryCutRequest r,Authentication auth){if(auth==null)return ResponseEntity.status(401).build();var s=shortages.findById(id).orElse(null);if(s==null)return ResponseEntity.notFound().build();if("RESOLVED".equals(s.getStatus())||"DELETED".equals(s.getStatus()))return ResponseEntity.badRequest().body(Map.of("error","Shortage is already resolved."));if("PENDING".equals(s.getStatus()))return ResponseEntity.badRequest().body(Map.of("error","Supplementary Falzoni production must be completed before supplementary cutting."));double required=s.getRemainingShortage(),actual=r.acceptedQuantity();String cycleKey=UUID.randomUUID().toString();s.closeForNextCycle();shortages.save(s);InventoryMeta sm=metaForSource(s.getSourceRunKey(),s.getPlanDate(),s.getPlanNo(),s.getSlNo());if(actual>required+0.000001)excess.save(new ExcessStock(s.getArticleCode(),s.getCuttingPart(),s.getSizeSide(),actual-required,cycleKey,sm.date(),sm.planNo(),sm.slNo()));else if(actual<required-0.000001)shortages.save(new ShortageRecord(s.getArticleCode(),s.getCuttingPart(),s.getSizeSide(),required-actual,cycleKey,sm.date(),sm.planNo(),sm.slNo()));return ResponseEntity.ok(Map.of("message","Supplementary cutting reconciled.","requiredQuantity",required,"actualQuantity",actual,"difference",actual-required,"status","RESOLVED","nextShortageCreated",actual<required-0.000001,"excessCreated",actual>required+0.000001));}
 private String allocationBlockReason(ShortageRecord shortage,ExcessStock stock){
  // P1_/P2_ are planning identities, not physical Article identities.
  // Compare the canonical Article while preserving the original P1/P2 ownership
  // on each shortage/excess record. Never strip meaningful suffixes such as BRN.
  if(!Objects.equals(canonicalArticle(shortage.getArticleCode()),canonicalArticle(stock.getArticleCode())))
   return "Article does not match the shortage.";
  if(!Objects.equals(norm(shortage.getCuttingPart()),norm(stock.getCuttingPart())))
   return "Cutting Part does not match the shortage.";
  String source=norm(stock.getSizeSide()),target=norm(shortage.getSizeSide());
  if(source.length()<2||target.length()<2)return "Invalid source or target size/side.";
  char sourceSide=source.charAt(source.length()-1),targetSide=target.charAt(target.length()-1);
  int sourceSize,targetSize;try{sourceSize=Integer.parseInt(source.substring(0,source.length()-1));targetSize=Integer.parseInt(target.substring(0,target.length()-1));}catch(Exception ex){return "Invalid numeric size in source or target.";}
  boolean allow=false;
  try{
   // Master Data stores the human-readable Article (for example ANGUTTA),
   // while inventory records store the planning Article Code (for example P1_...).
   // Resolve the source cutting run back to its Planning Article before reading the flag.
   String masterArticle=resolveMasterArticle(shortage);
   for(MasterDataRow row:masterData.findByCategoryOrderBySourceSheetAscSourceRowAsc("ARTICLE_CUT_PARTS")){
    Map<String,String> data=mapper.readValue(row.getRowData(),new TypeReference<Map<String,String>>(){});
    boolean articleMatches=!masterArticle.isBlank() && norm(data.getOrDefault("article","" )).equals(norm(masterArticle));
    boolean cuttingPartMatches=Arrays.stream(data.getOrDefault("cuttingParts","").split("[,;/]")).anyMatch(v->norm(v).equals(norm(shortage.getCuttingPart())));
    if(articleMatches && cuttingPartMatches){
     allow="YES".equalsIgnoreCase(Objects.toString(data.get("allowLRAllocation"),"NO"));
     break;
    }
   }
  }catch(Exception ignored){}
  if(sourceSize<targetSize)return "Source size must be equal to or larger than the required shortage size.";
  if(!allow&&sourceSide!=targetSide)return "L & R allocation is disabled for this Article and Cutting Part.";
  return null;
 }
 private String resolveMasterArticle(ShortageRecord shortage){
  try{
   Long runId=Long.valueOf(Objects.toString(shortage.getSourceRunKey(),""));
   ProductionRun sourceRun=runs.findById(runId).orElse(null);
   if(sourceRun==null)return "";
   String[] bits=Objects.toString(sourceRun.getSfKey(),"").split("_");
   if(bits.length<2)return "";
   LocalDate date=LocalDate.parse(bits[1]);
   java.util.regex.Matcher pm=java.util.regex.Pattern.compile("(?:^|_)PLAN-([^_]+)").matcher(sourceRun.getSfKey());
   java.util.regex.Matcher sm=java.util.regex.Pattern.compile("(?:^|_)SL-([^_]+)").matcher(sourceRun.getSfKey());
   String planNo=pm.find()?pm.group(1):"",slNo=sm.find()?sm.group(1):"";
   return plans.findAll().stream()
    .filter(x->x.getPlanDate().equals(date))
    .filter(x->canonicalArticle(x.getArticleCode()).equals(canonicalArticle(shortage.getArticleCode())))
    .filter(x->planNo.isBlank()||Objects.toString(x.getPlanNo(),"").equalsIgnoreCase(planNo))
    .filter(x->slNo.isBlank()||Objects.toString(x.getSlNo(),"").equalsIgnoreCase(slNo))
    .map(PlanningRecord::getArticle).filter(Objects::nonNull).findFirst().orElse("");
  }catch(Exception ignored){return "";}
 }
 private String canonicalArticle(String value){return norm(value).replaceFirst("^P[0-9]+_","");}
 private String norm(String v){return Objects.toString(v,"").trim().toUpperCase(Locale.ROOT).replaceAll("\\s+","");} private boolean admin(Authentication a){return a!=null&&a.getAuthorities().stream().anyMatch(x->"ROLE_ADMIN".equals(x.getAuthority()));} private ResponseEntity<?> forbidden(){return ResponseEntity.status(403).body(Map.of("error","Only administrators can configure size compatibility."));}
}
