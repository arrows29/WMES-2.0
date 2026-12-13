package in.wmes.api;

import in.wmes.repo.*;
import in.wmes.domain.*;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import java.time.*;
import java.util.*;
import java.util.stream.Collectors;

@RestController
public class DashboardController {
    private final ProductionRunRepository runs;
    private final FactoryMachineRepository machines;
    private final PlanningRecordRepository planning;
    private final MachineIdleRepository idles;
    private final ShortageRecordRepository shortages;
    private final ExcessStockRepository excess;
    private final MachineAvailabilityHistoryRepository availability;

    public DashboardController(ProductionRunRepository runs, FactoryMachineRepository machines,
            PlanningRecordRepository planning, MachineIdleRepository idles,
            ShortageRecordRepository shortages, ExcessStockRepository excess,
            MachineAvailabilityHistoryRepository availability) {
        this.runs=runs; this.machines=machines; this.planning=planning; this.idles=idles;
        this.shortages=shortages; this.excess=excess; this.availability=availability;
    }

    @GetMapping("/api/dashboard/summary")
    public Map<String,Object> summary() {
        List<FactoryMachine> activeMachines=machines.findByActiveTrueOrderByNameAsc();
        List<ProductionRun> allRuns=runs.findAll();
        List<MachineIdle> openIdles=idles.findTop300ByStatusOrderByStartAtDesc("OPEN");
        // A99: pending shortage counts are stage-specific. A shortage starts in the
        // Falzoni queue, moves to AWAITING_CUTTING only after Falzoni is completed,
        // and is resolved by the existing Cutting workflow. Do not change that workflow.
        List<ShortageRecord> shortageRows=shortages.findAll().stream()
                .filter(x -> x.getRemainingShortage() > 0.000001)
                .filter(x -> !Set.of("RESOLVED", "DELETED").contains(
                        Objects.toString(x.getStatus(), "").trim().toUpperCase(Locale.ROOT)))
                .toList();
        List<ExcessStock> excessRows=excess.findAll().stream().filter(x->x.getAvailableQuantity()>0.000001 && !Set.of("DELETED","CONSUMED").contains(Objects.toString(x.getStatus(),"").toUpperCase())).toList();
        LocalDate today=LocalDate.now(ZoneId.of("Asia/Kolkata"));
        List<MachineAvailabilityHistory> todays=availability.findByAvailabilityDateBetweenOrderByAvailabilityDateAscShiftNameAscMachineNameAsc(today,today);
        Map<String,MachineAvailabilityHistory> latest=new HashMap<>();
        for(MachineAvailabilityHistory h:todays){String k=h.getMachineId()+"|"+h.getShiftName();MachineAvailabilityHistory old=latest.get(k);if(old==null||h.getSavedAt().isAfter(old.getSavedAt()))latest.put(k,h);}
        Map<String,Object> out=new LinkedHashMap<>();
        for(String section:List.of("FALZONI","CUTTING")){
            List<FactoryMachine> sectionMachines=activeMachines.stream().filter(m->section.equalsIgnoreCase(m.getSection())).toList();
            Set<String> running=allRuns.stream().filter(r->"IN_PROGRESS".equals(r.getStatus())).map(ProductionRun::getMachine).filter(Objects::nonNull).collect(Collectors.toSet());
            Set<String> broken=openIdles.stream().filter(x->"MACHINE_BREAKDOWN".equalsIgnoreCase(x.getEntryType())).map(MachineIdle::getMachine).collect(Collectors.toSet());
            Set<String> explicitlyUnavailable=latest.values().stream().filter(x->section.equalsIgnoreCase(x.getSection())&&"UNAVAILABLE".equalsIgnoreCase(x.getAvailability())).map(MachineAvailabilityHistory::getMachineName).collect(Collectors.toSet());
            long runningCount=sectionMachines.stream().filter(m->running.contains(m.getName())&&!broken.contains(m.getName())&&!explicitlyUnavailable.contains(m.getName())).count();
            long breakdownCount=sectionMachines.stream().filter(m->broken.contains(m.getName())||explicitlyUnavailable.contains(m.getName())).count();
            long availableCount=Math.max(0,sectionMachines.size()-breakdownCount);
            long idleCount=Math.max(0,availableCount-runningCount);
            Set<String> pendingShortageStatuses = "FALZONI".equals(section)
                    ? Set.of("PENDING", "AWAITING_FALZONI", "IN_SUPPLEMENTARY_FALZONI")
                    : Set.of("AWAITING_CUTTING");
            long shortageCount=shortageRows.stream()
                    .filter(x -> pendingShortageStatuses.contains(
                            Objects.toString(x.getStatus(), "").trim().toUpperCase(Locale.ROOT)))
                    .map(ShortageRecord::getArticleCode)
                    .filter(Objects::nonNull)
                    .map(x -> x.trim().toUpperCase(Locale.ROOT))
                    .filter(x -> !x.isBlank())
                    .distinct()
                    .count();
            long excessCount=excessRows.stream().map(ExcessStock::getArticleCode).filter(Objects::nonNull).distinct().count();
            out.put(section.toLowerCase(Locale.ROOT),Map.of("shortageArticlesPending",shortageCount,"excessArticlesAvailable",excessCount,"runningMachines",runningCount,"breakdownMachines",breakdownCount,"availableMachines",availableCount,"idleMachines",idleCount));
        }
        List<Map<String,Object>> liveMachines=new ArrayList<>();
        for(FactoryMachine m:activeMachines){
            ProductionRun runningRun=allRuns.stream().filter(r->"IN_PROGRESS".equals(r.getStatus())&&m.getName().equalsIgnoreCase(Objects.toString(r.getMachine(),""))).findFirst().orElse(null);
            MachineIdle openIdle=openIdles.stream().filter(x->m.getName().equalsIgnoreCase(Objects.toString(x.getMachine(),""))).findFirst().orElse(null);
            MachineAvailabilityHistory availHist=latest.values().stream().filter(x->Objects.equals(x.getMachineId(),m.getId())).max(Comparator.comparing(MachineAvailabilityHistory::getSavedAt)).orElse(null);
            String availState=availHist==null?"NOT_RECORDED":Objects.toString(availHist.getAvailability(),"AVAILABLE").toUpperCase(Locale.ROOT);
            String liveState;
            if(openIdle!=null) liveState="MACHINE_BREAKDOWN".equalsIgnoreCase(openIdle.getEntryType())?"BREAKDOWN":"IDLE";
            else if("UNAVAILABLE".equalsIgnoreCase(availState)) liveState="UNAVAILABLE";
            else if(runningRun!=null) liveState="RUNNING";
            else liveState="AVAILABLE";
            String operator=runningRun!=null?Objects.toString(runningRun.getOperatorName(),""):(openIdle!=null?Objects.toString(openIdle.getOperatorName(),""):(availHist!=null?Objects.toString(availHist.getOperatorName(),""):""));
            String detail=runningRun!=null?(Objects.toString(runningRun.getArticleCode(),"")+" · "+Objects.toString(runningRun.getComponentName(),"").replaceFirst("^CUTTING: ","")):(openIdle!=null?Objects.toString(openIdle.getReason(),""):(availHist!=null?Objects.toString(availHist.getRemarks(),""):""));
            Map<String,Object> item=new LinkedHashMap<>();
            item.put("machineName",m.getName());
            item.put("section",m.getSection());
            item.put("availability",availState);
            item.put("liveState",liveState);
            item.put("operator",operator);
            item.put("detail",detail);
            liveMachines.add(item);
        }
        out.put("liveMachines",liveMachines);
        out.put("asOf",LocalDateTime.now(ZoneId.of("Asia/Kolkata")).toString());
        return out;
    }
}
