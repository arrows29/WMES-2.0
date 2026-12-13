package in.wmes.api;

import com.fasterxml.jackson.core.type.TypeReference; import com.fasterxml.jackson.databind.ObjectMapper;
import in.wmes.domain.*; import in.wmes.repo.*;
import jakarta.transaction.Transactional; import jakarta.validation.Valid; import jakarta.validation.constraints.*;
import org.springframework.http.*; import org.springframework.web.bind.annotation.*;
import java.time.LocalDate; import java.util.*;

@RestController @RequestMapping("/api/sf")
public class LinkedProductionController {
 private final ProductionRunRepository runs; private final PlanningRecordRepository plans; private final MasterDataRowRepository master; private final ObjectMapper mapper;
 public LinkedProductionController(ProductionRunRepository r,PlanningRecordRepository p,MasterDataRowRepository m,ObjectMapper o){runs=r;plans=p;master=m;mapper=o;}
 public record LinkRequest(@NotBlank String sfKey,@NotBlank String articleCode,@NotBlank String componentName,Double plannedLengthMeters,String planningDate,String planNo,String slNo){}
 @GetMapping("/runs/{id}/link-candidates") public ResponseEntity<?> candidates(@PathVariable Long id,@RequestParam String date)throws Exception{
  ProductionRun base=runs.findById(id).orElse(null);if(base==null)return ResponseEntity.notFound().build();if(!"IN_PROGRESS".equals(base.getStatus())||base.getSharedSessionId()==null)return ResponseEntity.badRequest().body(Map.of("error","Link Article is available only for an active production session."));
  ensureBaseContext(base);if(clean(base.getFolderSize()).isBlank())return ResponseEntity.status(409).body(Map.of("error","The running SF Part needs Folder Size configured in Master Data before linking."));
  LocalDate d=LocalDate.parse(date);Map<String,Map<String,Object>> result=new LinkedHashMap<>();
  List<PlanningRecord> dateRows=plans.findByPlanDateOrderByPlanNoAscSlNoAscArticleAscSizeAsc(d);
  for(PlanningRecord pr:dateRows){String article=clean(pr.getArticle()),articleCode=clean(pr.getArticleCode()),planNo=clean(pr.getPlanNo()),slNo=clean(pr.getSlNo());String identity=articleCode+"|"+planNo+"|"+slNo;
   Map<String,Object> item=result.computeIfAbsent(identity,k->{Map<String,Object>x=new LinkedHashMap<>();x.put("article",article);x.put("articleCode",articleCode);x.put("planNo",planNo);x.put("slNo",slNo);x.put("sfParts",new LinkedHashSet<String>());return x;});
   for(MasterDataRow mr:master.findByCategoryOrderBySourceSheetAscSourceRowAsc("ARTICLE_CUT_PARTS")){Map<String,String> md=mapper.readValue(mr.getRowData(),new TypeReference<Map<String,String>>(){});if(!article.equalsIgnoreCase(clean(md.get("article"))))continue;for(int i=1;i<=7;i++){String part=clean(md.get("sfPart"+i));if(!part.isBlank()&&normFolder(folder(md,i)).equals(normFolder(base.getFolderSize()))){@SuppressWarnings("unchecked") Set<String> parts=(Set<String>)item.get("sfParts");parts.add(part);}}}
  }
  List<Map<String,Object>> out=new ArrayList<>();for(Map<String,Object> a:result.values()){@SuppressWarnings("unchecked") Set<String> parts=(Set<String>)a.get("sfParts");if(parts.isEmpty())continue;a.put("sfParts",new ArrayList<>(parts));out.add(a);}return ResponseEntity.ok(Map.of("baseRunId",id,"folderSize",base.getFolderSize(),"articles",out));
 }
 @PostMapping("/runs/{id}/link") @Transactional public ResponseEntity<?> link(@PathVariable Long id,@Valid @RequestBody LinkRequest r)throws Exception{
  ProductionRun base=runs.findById(id).orElse(null);if(base==null)return ResponseEntity.notFound().build();if(!"IN_PROGRESS".equals(base.getStatus())||base.getSharedSessionId()==null)return ResponseEntity.badRequest().body(Map.of("error","Only an in-progress production session can accept linked Articles."));
  if(runs.existsBySfKey(r.sfKey()))return ResponseEntity.status(409).body(Map.of("error","This SF operation already has a production record."));
  List<PlanningRecord> planRows=plans.findAllByOrderByPlanDateDescIdAsc().stream().filter(p->p.getArticleCode().equals(r.articleCode())&&(r.planningDate()==null||r.planningDate().isBlank()||p.getPlanDate().equals(LocalDate.parse(r.planningDate())))&&(r.planNo()==null||r.planNo().isBlank()||p.getPlanNo().equalsIgnoreCase(r.planNo()))&&(r.slNo()==null||r.slNo().isBlank()||p.getSlNo().equalsIgnoreCase(r.slNo()))).toList();if(planRows.isEmpty())return ResponseEntity.badRequest().body(Map.of("error","The selected planning identity is not present in planning."));String article=planRows.get(0).getArticle();boolean eligible=false;
  for(MasterDataRow mr:master.findByCategoryOrderBySourceSheetAscSourceRowAsc("ARTICLE_CUT_PARTS")){Map<String,String> md=mapper.readValue(mr.getRowData(),new TypeReference<Map<String,String>>(){});if(!article.equalsIgnoreCase(clean(md.get("article"))))continue;for(int i=1;i<=7;i++)if(clean(md.get("sfPart"+i)).equalsIgnoreCase(r.componentName())&&normFolder(folder(md,i)).equals(normFolder(base.getFolderSize())))eligible=true;}
  if(!eligible)return ResponseEntity.status(409).body(Map.of("error","The selected SF Part does not match the active session Folder Size."));
  ProductionRun linked=new ProductionRun(r.sfKey(),r.articleCode(),r.componentName(),base.getMachine(),base.getOperatorName(),base.getSecondOperator(),base.getShift(),base.getStartAt(),base.getStartedBy());linked.setPlannedLengthMeters(r.plannedLengthMeters());linked.setFolderSize(base.getFolderSize());linked.setSharedSessionId(base.getSharedSessionId());return ResponseEntity.status(HttpStatus.CREATED).body(runs.save(linked));
 }
 private void ensureBaseContext(ProductionRun base)throws Exception{
  if(!clean(base.getFolderSize()).isBlank())return;
  String article=plans.findAllByOrderByPlanDateDescIdAsc().stream().filter(p->p.getArticleCode().equals(base.getArticleCode())).map(PlanningRecord::getArticle).findFirst().orElse("");
  for(MasterDataRow mr:master.findByCategoryOrderBySourceSheetAscSourceRowAsc("ARTICLE_CUT_PARTS")){
   Map<String,String> md=mapper.readValue(mr.getRowData(),new TypeReference<Map<String,String>>(){});
   if(!article.equalsIgnoreCase(clean(md.get("article"))))continue;
   for(int i=1;i<=7;i++)if(clean(md.get("sfPart"+i)).equalsIgnoreCase(clean(base.getComponentName()))){
    if(clean(base.getFolderSize()).isBlank())base.setFolderSize(folder(md,i));
    return;
   }
  }
 }
 private String normFolder(String s){return clean(s).toUpperCase(Locale.ROOT).replace("×","X").replaceAll("\\s+"," ").replaceAll("\\s*X\\s*","X").replaceAll("\\s*MM$","").trim();}
 private String folder(Map<String,String> d,int i){String in=clean(d.get("sfPart"+i+"FolderIn")),out=clean(d.get("sfPart"+i+"FolderOut"));return in.isBlank()||out.isBlank()?"":in+" × "+out;} private String clean(String s){return s==null?"":s.trim();}
}
