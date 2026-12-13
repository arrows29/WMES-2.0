package in.wmes.api;

import in.wmes.domain.FactoryMachine;
import in.wmes.domain.MachineIdle;
import in.wmes.domain.ProductionRun;
import in.wmes.repo.FactoryMachineRepository;
import in.wmes.repo.MachineIdleRepository;
import in.wmes.repo.ProductionRunRepository;
import java.util.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/monitoring")
public class MachineMonitoringController {
    private final FactoryMachineRepository machines;
    private final ProductionRunRepository runs;
    private final MachineIdleRepository idles;

    public MachineMonitoringController(FactoryMachineRepository machines, ProductionRunRepository runs,
                                       MachineIdleRepository idles) {
        this.machines = machines;
        this.runs = runs;
        this.idles = idles;
    }

    @GetMapping("/machines")
    public Map<String, Object> machines(@RequestParam(defaultValue = "ALL") String section) {
        List<ProductionRun> activeRuns = runs.findByStatusOrderByStartAtDesc("IN_PROGRESS");
        List<MachineIdle> openEntries = idles.findByStatusOrderByStartAtDesc("OPEN");
        List<Map<String, Object>> result = new ArrayList<>();

        for (FactoryMachine machine : machines.findByActiveTrueOrderByNameAsc()) {
            String machineSection = machine.getSection();
            if (!"ALL".equalsIgnoreCase(section) && !machineSection.equalsIgnoreCase(section)) continue;

            List<ProductionRun> machineRuns = activeRuns.stream()
                .filter(run -> run.getMachine() != null && run.getMachine().equalsIgnoreCase(machine.getName()))
                .toList();
            MachineIdle openIdle = openEntries.stream()
                .filter(entry -> entry.getMachine() != null && entry.getMachine().equalsIgnoreCase(machine.getName()))
                .findFirst().orElse(null);

            Map<String, Object> item = new LinkedHashMap<>();
            item.put("machineId", machine.getId());
            item.put("machineName", machine.getName());
            item.put("section", machineSection);
            item.put("activeRuns", machineRuns);
            item.put("idleEntry", openIdle);
            if (openIdle != null) {
                item.put("status", "MACHINE_BREAKDOWN".equalsIgnoreCase(openIdle.getEntryType())
                    ? "BREAKDOWN" : "MACHINE_IDLE");
            } else if (!machineRuns.isEmpty()) {
                item.put("status", "RUNNING");
            } else {
                item.put("status", "NO_ARTICLES_RUNNING");
            }
            result.add(item);
        }
        return Map.of("section", section, "machines", result);
    }
}
