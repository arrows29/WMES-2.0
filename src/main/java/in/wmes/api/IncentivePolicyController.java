package in.wmes.api;

import in.wmes.domain.IncentivePolicy;
import in.wmes.repo.IncentivePolicyRepository;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.*;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

@RestController
@RequestMapping("/api/incentives")
public class IncentivePolicyController {
    private static final Set<String> ELIGIBILITY = Set.of("ACHIEVE_STANDARD","EXCEED_STANDARD","FIXED_ADDITIONAL","EFFICIENCY_PERCENTAGE","EFFICIENCY_SLABS","CUSTOM_FORMULA");
    private static final Set<String> PAYOUTS = Set.of("FIXED_PER_RECORD","PER_ADDITIONAL_METRE","PER_ADDITIONAL_PIECE","PER_PERCENTAGE_POINT","BASE_AMOUNT_PERCENTAGE","EFFICIENCY_SLAB_PAYOUT","PER_SHIFT","PER_OPERATOR","TEAM_SHARED","ARTICLE_WISE","SF_PART_WISE","CUSTOM_FORMULA","TIME_STUDY_ADDITIONAL_RATE");
    private final IncentivePolicyRepository policies;
    private final ReportsController reports;
    public IncentivePolicyController(IncentivePolicyRepository policies, ReportsController reports){this.policies=policies;this.reports=reports;}

    @GetMapping("/policies")
    public ResponseEntity<?> policies(Authentication auth) {
        if(!isAdmin(auth)) return forbidden();
        LocalDate today=LocalDate.now();
        List<Map<String,Object>> list = policies.findAll().stream()
            .filter(p -> isAdmin(auth) || (p.isActive() && !p.getEffectiveFrom().isAfter(today) && (p.getEffectiveTo()==null || !p.getEffectiveTo().isBefore(today))))
            .sorted(Comparator.comparing(IncentivePolicy::getCreatedAt).reversed()).map(this::view).toList();
        return ResponseEntity.ok(list);
    }

    @GetMapping("/policies/active")
    public ResponseEntity<?> activePolicy(Authentication auth) {
        if(!isAdmin(auth)) return forbidden();
        LocalDate today=LocalDate.now();
        return policies.findAll().stream().filter(IncentivePolicy::isActive)
            .filter(p -> !p.getEffectiveFrom().isAfter(today) && (p.getEffectiveTo()==null || !p.getEffectiveTo().isBefore(today)))
            .max(Comparator.comparing(IncentivePolicy::getEffectiveFrom).thenComparing(IncentivePolicy::getCreatedAt))
            .<ResponseEntity<?>>map(p -> ResponseEntity.ok(view(p)))
            .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error","No active incentive policy is effective today. Ask an Admin to configure one.")));
    }

    @PostMapping("/policies")
    @Transactional
    public ResponseEntity<?> create(@RequestBody Map<String,Object> body, Authentication auth) {
        if(!isAdmin(auth)) return forbidden();
        String error=validate(body); if(error!=null)return ResponseEntity.badRequest().body(Map.of("error",error));
        IncentivePolicy p=from(body,auth.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("message","Incentive policy saved.","policy",view(policies.save(p))));
    }

    @PutMapping("/policies/{id}")
    @Transactional
    public ResponseEntity<?> revise(@PathVariable Long id,@RequestBody Map<String,Object> body,Authentication auth) {
        if(!isAdmin(auth)) return forbidden();
        IncentivePolicy old=policies.findById(id).orElse(null); if(old==null)return ResponseEntity.notFound().build();
        String error=validate(body); if(error!=null)return ResponseEntity.badRequest().body(Map.of("error",error));
        old.deactivate(); policies.save(old);
        IncentivePolicy next=from(body,auth.getName());
        return ResponseEntity.ok(Map.of("message","A new policy version was created. Previous policy history was retained.","policy",view(policies.save(next))));
    }

    @PostMapping("/policies/{id}/activate")
    @Transactional
    public ResponseEntity<?> activate(@PathVariable Long id,Authentication auth) {
        if(!isAdmin(auth))return forbidden();
        IncentivePolicy selected=policies.findById(id).orElse(null); if(selected==null)return ResponseEntity.notFound().build();
        // Keep prior policy versions active for their historical effective dates.
        // For overlapping effective ranges, calculation selects the latest effectiveFrom.
        selected.activate(); policies.save(selected);
        return ResponseEntity.ok(Map.of("message","Incentive policy activated.","policy",view(selected)));
    }

    @PostMapping("/policies/{id}/deactivate")
    @Transactional
    public ResponseEntity<?> deactivate(@PathVariable Long id,Authentication auth) {
        if(!isAdmin(auth))return forbidden();
        IncentivePolicy p=policies.findById(id).orElse(null); if(p==null)return ResponseEntity.notFound().build();
        p.deactivate();policies.save(p);return ResponseEntity.ok(Map.of("message","Policy deactivated."));
    }

    @DeleteMapping("/policies/{id}")
    @Transactional
    public ResponseEntity<?> deletePolicy(@PathVariable Long id,Authentication auth) {
        if(!isAdmin(auth)) return forbidden();
        IncentivePolicy p=policies.findById(id).orElse(null);
        if(p==null) return ResponseEntity.notFound().build();
        if(p.isActive()) return ResponseEntity.badRequest().body(Map.of("error","Deactivate the policy before deleting it."));
        policies.delete(p);
        return ResponseEntity.ok(Map.of("message","Inactive incentive policy deleted."));
    }

    @GetMapping("/calculate")
    public ResponseEntity<?> calculate(
        @RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate fromDate,
        @RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate toDate,
        @RequestParam(required=false) String shift,
        @RequestParam(required=false) String operator,
        @RequestParam(required=false) String article,
        @RequestParam(required=false) String machine,
        @RequestParam(required=false) String section,
        @RequestParam(required=false) Long policyId,
        Authentication auth) {
        if(!isAdmin(auth)) return forbidden();
        if(toDate.isBefore(fromDate))return ResponseEntity.badRequest().body(Map.of("error","To Date must be on or after From Date."));
        if(policyId!=null&&!isAdmin(auth))return forbidden();
        ResponseEntity<?> base=reports.incentives(fromDate,toDate,shift,operator,article,section,machine);
        if(!base.getStatusCode().is2xxSuccessful())return base;
        @SuppressWarnings("unchecked") Map<String,Object> data=(Map<String,Object>)base.getBody();
        @SuppressWarnings("unchecked") List<Map<String,Object>> source=(List<Map<String,Object>>)data.getOrDefault("rows",List.of());
        List<IncentivePolicy> all=policies.findAll();
        IncentivePolicy explicit=policyId==null?null:all.stream().filter(p->p.getId().equals(policyId)).findFirst().orElse(null);
        if(policyId!=null&&explicit==null)return ResponseEntity.notFound().build();
        List<Map<String,Object>> result=new ArrayList<>();
        for(Map<String,Object> original:source) {
            if(machine!=null&&!machine.isBlank()&&!Objects.toString(original.get("machine"),"").toLowerCase(Locale.ROOT).contains(machine.toLowerCase(Locale.ROOT)))continue;
            Map<String,Object> row=new LinkedHashMap<>(original);
            LocalDate date; try{date=LocalDate.parse(Objects.toString(row.get("planDate")));}catch(Exception ex){date=fromDate;}
            final LocalDate policyDate = date;
            String rowSection=Objects.toString(row.get("section"),"").toUpperCase(Locale.ROOT);
            IncentivePolicy policy=explicit!=null?explicit:all.stream().filter(IncentivePolicy::isActive)
                .filter(p->"BOTH".equalsIgnoreCase(p.getSection())||blank(p.getSection())||p.getSection().equalsIgnoreCase(rowSection))
                .filter(p->!p.getEffectiveFrom().isAfter(policyDate)&&(p.getEffectiveTo()==null||!p.getEffectiveTo().isBefore(policyDate)))
                .max(Comparator.comparing(IncentivePolicy::getEffectiveFrom).thenComparing(IncentivePolicy::getCreatedAt)).orElse(null);
            applyCalculation(row,policy);
            result.add(row);
        }
        applyGroupedPayouts(result, all);
        List<Map<String,Object>> operatorSummary=buildOperatorSummary(result);
        Map<String,Object> out=new LinkedHashMap<>();out.put("rows",result);out.put("operatorSummary",operatorSummary);out.put("recordCount",result.size());
        out.put("policies",isAdmin(auth)?all.stream().map(this::view).toList():List.of());
        out.put("selectedPolicyId",explicit==null?null:explicit.getId());
        out.put("shifts",data.getOrDefault("shifts",List.of()));
        out.put("note",Objects.toString(data.get("basis"),"")+" In-progress records are estimates and are not payable. Idle time with a recorded reason carries zero penalty; idle time without reason is deducted only when Machine Availability is AVAILABLE.");
        return ResponseEntity.ok(out);
    }


    @GetMapping(value="/export.xlsx", produces="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    public ResponseEntity<byte[]> exportExcel(
        @RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate fromDate,
        @RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE) LocalDate toDate,
        @RequestParam(required=false) String shift,
        @RequestParam(required=false) String operator,
        @RequestParam(required=false) String article,
        @RequestParam(required=false) String machine,
        @RequestParam(required=false) String section,
        @RequestParam(required=false) Long policyId,
        Authentication auth) throws IOException {
        if(!isAdmin(auth))return ResponseEntity.status(HttpStatus.FORBIDDEN).body(new byte[0]);
        ResponseEntity<?> calculated=calculate(fromDate,toDate,shift,operator,article,machine,section,policyId,auth);
        if(!calculated.getStatusCode().is2xxSuccessful())return ResponseEntity.status(calculated.getStatusCode()).body(new byte[0]);
        @SuppressWarnings("unchecked") Map<String,Object> payload=(Map<String,Object>)calculated.getBody();
        @SuppressWarnings("unchecked") List<Map<String,Object>> rows=(List<Map<String,Object>>)payload.getOrDefault("rows",List.of());
        @SuppressWarnings("unchecked") List<Map<String,Object>> summary=(List<Map<String,Object>>)payload.getOrDefault("operatorSummary",List.of());
        String[] sumKeys={"operator","recordCount","eligibleCount","falzoniOutputMeters","cuttingOutputPieces","totalRunMinutes","idleWithReasonMinutes","idleWithoutReasonMinutes","grossIncentive","damageDeduction","idleLossDeduction","totalNetPayout"};
        String[] sumHeaders={"Operator","Total Segments","Eligible Segments","Falzoni Output (m)","Cutting Output (pcs)","Run Time (min)","Idle With Reason (min)","Idle Without Reason (min)","Gross Incentive (INR)","Damage Deduction (INR)","Idle Loss Deduction (INR)","Total Net Payout (INR)"};
        String[] keys={"planDate","productionEntryDate","segmentIndex","segmentCount","shiftDate","segmentStartAt","segmentEndAt","planNo","slNo","section","article","sfPart","machine","machineAvailabilityStatus","operator","operatorAtStart","operatorAtCompletion","shift","runMinutes","idleWithReasonMinutes","idleWithoutReasonMinutes","actualOutput","standardOutput","outputUnit","damageQuantity","efficiencyPercent","outputSharePercent","eligibleOutput","grossIncentive","damageDeduction","idleLossDeduction","incentivePercentage","incentiveAmount","eligible","eligibilityReason","status","policyName"};
        String[] headers={"Planning Date","Production Entry Date","Segment","Segment Count","Shift Date","Segment Start","Segment End","Plan","SL","Section","Article","SF / Cutting Part","Machine","Machine Availability","Operator","Operator at Start","Operator at Completion","Shift","Run Time (min)","Idle With Reason (min)","Idle Without Reason (min)","Actual Output","Standard Output","Unit","Damage","Efficiency %","Output Share %","Eligible Output","Gross Incentive (INR)","Damage Deduction (INR)","Idle Loss Deduction (INR)","Incentive %","Net Incentive (INR)","Eligible","Eligibility Reason","Status","Policy"};
        try(Workbook wb=new XSSFWorkbook();ByteArrayOutputStream out=new ByteArrayOutputStream()) {
            CellStyle bold=wb.createCellStyle();Font font=wb.createFont();font.setBold(true);bold.setFont(font);
            Sheet sumSheet=wb.createSheet("Operator Summary");Row sHead=sumSheet.createRow(0);
            for(int c=0;c<sumHeaders.length;c++){Cell cell=sHead.createCell(c);cell.setCellValue(sumHeaders[c]);cell.setCellStyle(bold);}
            int sRowNum=1;
            for(Map<String,Object> data:summary){Row row=sumSheet.createRow(sRowNum++);for(int c=0;c<sumKeys.length;c++){Cell cell=row.createCell(c);Object v=data.get(sumKeys[c]);if(v==null)cell.setBlank();else if(v instanceof Number n)cell.setCellValue(n.doubleValue());else cell.setCellValue(String.valueOf(v));}}
            for(int c=0;c<sumHeaders.length;c++)sumSheet.autoSizeColumn(c);

            Sheet sheet=wb.createSheet("Operator Incentives");Row head=sheet.createRow(0);
            for(int c=0;c<headers.length;c++){Cell cell=head.createCell(c);cell.setCellValue(headers[c]);cell.setCellStyle(bold);}
            int rowNum=1;
            for(Map<String,Object> data:rows){Row row=sheet.createRow(rowNum++);for(int c=0;c<keys.length;c++){Cell cell=row.createCell(c);Object v=data.get(keys[c]);if(v==null)cell.setBlank();else if(v instanceof Number n)cell.setCellValue(n.doubleValue());else cell.setCellValue(String.valueOf(v));}}
            for(int c=0;c<headers.length;c++)sheet.autoSizeColumn(c);
            wb.write(out);
            return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION,"attachment; filename=WMES-Operator-Incentives.xlsx")
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")).body(out.toByteArray());
        }
    }

    private void applyCalculation(Map<String,Object> r,IncentivePolicy p) {
        double actual=num(r.get("actualOutput")), standard=num(r.get("standardOutput"));
        double payoutShare=Math.max(0d,Math.min(1d,num(r.get("outputSharePercent"))/100d));
        String unit=Objects.toString(r.get("outputUnit"),"m");
        double efficiency=standard>0?actual/standard*100d:0d;
        boolean estimated=Boolean.TRUE.equals(r.get("estimated"));
        String reason=""; boolean eligible=false;
        double eligibleOutput=Math.max(0,actual-standard);
        if(p==null) reason="No effective incentive policy";
        else if(estimated) reason="Estimated/in-progress production is not payable";
        else if(Boolean.TRUE.equals(r.get("standardMissing"))) reason="A valid Time Study standard is missing";
        else if(standard<=0 || num(r.get("runMinutes"))<=0) reason="A valid productive duration is required for incentive calculation";
        else if("TIME_STUDY_ADDITIONAL_RATE".equals(p.getPayoutMethod())) {
            double runMinutes=num(r.get("runMinutes"));
            double actualRate=runMinutes>0?actual/runMinutes:0d;
            double standardRate=runMinutes>0?standard/runMinutes:0d;
            double minOutput=p.getMinimumOutput()==null?0d:p.getMinimumOutput();
            if(actual<minOutput) reason="Minimum output requirement not met";
            else if(runMinutes<=0 || standardRate<=0) reason="A valid productive duration and Time Study rate are required";
            else eligible=actualRate>=standardRate;
            r.put("actualRatePerMinute",round(actualRate));
            r.put("standardRatePerMinute",round(standardRate));
            if(!eligible&&reason.isBlank()) reason="Actual production rate is below the Time Study standard";
        } else {
            double target=p.getTargetEfficiency()==null?100d:p.getTargetEfficiency();
            switch(p.getEligibilityCriteria()) {
                case "ACHIEVE_STANDARD" -> eligible=efficiency>=target;
                case "EXCEED_STANDARD", "FIXED_ADDITIONAL" -> eligible=eligibleOutput>0;
                case "EFFICIENCY_PERCENTAGE" -> eligible=efficiency>=target;
                case "EFFICIENCY_SLABS" -> eligible=slabRate(p.getSlabRules(),efficiency)>0;
                case "CUSTOM_FORMULA" -> eligible=customEligible(p.getCustomFormula(),efficiency,actual,standard,target);
                default -> reason="Unsupported eligibility criterion";
            }
            if(!eligible&&reason.isBlank()) reason="Eligibility threshold not met";
        }

        double amount=0d, incentivePercent=0d, grossOut=0d, dmgOut=0d, idleOut=0d;
        boolean machineAvailable=Boolean.TRUE.equals(r.get("machineAvailable"));
        double idleWithReasonMin=Math.max(0d,num(r.get("idleWithReasonMinutes")));
        double rawIdleWithoutReasonMin=Math.max(0d,num(r.get("idleWithoutReasonMinutes")));
        double chargeableIdleWithoutReasonMin=machineAvailable?rawIdleWithoutReasonMin:0d;
        if(p!=null&&eligible) {
            double target=p.getTargetEfficiency()==null?100d:p.getTargetEfficiency();
            double excessPoints=Math.max(0,efficiency-target);
            switch(p.getPayoutMethod()) {
                case "TIME_STUDY_ADDITIONAL_RATE" -> {
                    double runMinutes=num(r.get("runMinutes"));
                    double actualRate=runMinutes>0?actual/runMinutes:0d;
                    double standardRate=runMinutes>0?standard/runMinutes:0d;
                    double gross=(num(p.getBasicIncentive())+Math.max(0d,actualRate-standardRate)*num(p.getAmountPerUnit()))*payoutShare;
                    if(p.getMaxPayout()!=null&&p.getMaxPayout()>0)gross=Math.min(gross,p.getMaxPayout());
                    double damage=Math.max(0d,num(r.get("damageQuantity")));
                    double deduction=damage*num(p.getDamageDeductionRate());
                    double idleDeduction=0d;
                    if(machineAvailable && chargeableIdleWithoutReasonMin>0d) {
                        if(p.getIdleDeductionRate()!=null && p.getIdleDeductionRate()>0d) {
                            idleDeduction=chargeableIdleWithoutReasonMin*p.getIdleDeductionRate();
                        } else if((runMinutes+chargeableIdleWithoutReasonMin)>0d) {
                            idleDeduction=gross*(chargeableIdleWithoutReasonMin/(runMinutes+chargeableIdleWithoutReasonMin));
                        }
                    }
                    amount=Math.max(0d,gross-deduction-idleDeduction);
                    grossOut=gross; dmgOut=deduction; idleOut=idleDeduction;
                }
                case "FIXED_PER_RECORD" -> amount=num(p.getFixedAmount())*payoutShare;
                case "PER_ADDITIONAL_METRE" -> {
                    if(!"m".equalsIgnoreCase(unit)){reason="Per-metre payout is incompatible with Cutting pieces.";eligible=false;}
                    else amount=eligibleOutput*num(p.getAmountPerUnit());
                }
                case "PER_ADDITIONAL_PIECE" -> {
                    if(!"pcs".equalsIgnoreCase(unit)){reason="Per-piece payout is incompatible with Falzoni length.";eligible=false;}
                    else amount=eligibleOutput*num(p.getAmountPerUnit());
                }
                case "PER_PERCENTAGE_POINT" -> amount=excessPoints*num(p.getAmountPerPoint())*payoutShare;
                case "BASE_AMOUNT_PERCENTAGE" -> {
                    if(p.getBaseAmount()==null || p.getPercentageOfBase()==null) {
                        reason="Configure both Base Incentive Amount and Percentage of Base in the policy."; eligible=false;
                    } else {
                        amount=num(p.getBaseAmount())*num(p.getPercentageOfBase())/100d*payoutShare;
                        incentivePercent=num(p.getPercentageOfBase());
                    }
                }
                case "EFFICIENCY_SLAB_PAYOUT" -> {
                    double slab=slabRate(p.getSlabRules(),efficiency);
                    if(slab<=0){reason="No matching efficiency slab is configured.";eligible=false;}
                    else amount=num(p.getBaseAmount())*slab/100d*payoutShare;
                }
                case "PER_SHIFT", "PER_OPERATOR", "ARTICLE_WISE", "SF_PART_WISE", "TEAM_SHARED" -> amount=num(p.getFixedAmount())*payoutShare;
                case "CUSTOM_FORMULA" -> {
                    String formula=Objects.toString(p.getCustomFormula(),"BASE_AMOUNT_X_EFFICIENCY");
                    if("ADDITIONAL_METRES_X_RATE".equals(formula) && !"m".equalsIgnoreCase(unit)) {
                        reason="The selected custom formula uses metres and cannot be applied to Cutting pieces."; eligible=false;
                    } else if("ADDITIONAL_METRES_X_RATE".equals(formula)) amount=eligibleOutput*num(p.getAmountPerUnit());
                    else if("FIXED_IF_TARGET_MET".equals(formula)) amount=efficiency>=target?num(p.getFixedAmount())*payoutShare:0d;
                    else if("BASE_AMOUNT_X_EFFICIENCY".equals(formula)) amount=num(p.getBaseAmount())*efficiency/100d*payoutShare;
                    else { reason="Selected custom formula is an eligibility rule, not a payout formula."; eligible=false; }
                }
                default -> {reason="Unsupported payout method";eligible=false;}
            }
            if(eligible && incentivePercent==0d && amount>0d)
                incentivePercent=p.getBaseAmount()!=null&&p.getBaseAmount()>0?amount/p.getBaseAmount()*100d:0d;
            if(eligible && p.getMaxPayout()!=null&&p.getMaxPayout()>0) amount=Math.min(amount,p.getMaxPayout());
            if(!eligible) amount=0d;
        }
        r.put("grossIncentive",round(grossOut));r.put("damageDeduction",round(dmgOut));r.put("idleLossDeduction",round(idleOut));
        r.put("idleWithReasonMinutes",round(idleWithReasonMin));r.put("idleWithoutReasonMinutes",round(rawIdleWithoutReasonMin));
        r.put("chargeableIdleWithoutReasonMinutes",round(chargeableIdleWithoutReasonMin));
        r.put("machineAvailable",machineAvailable);
        r.put("machineAvailabilityStatus",Objects.toString(r.get("machineAvailabilityStatus"),"NOT_RECORDED"));
        r.put("efficiencyPercent",round(efficiency));r.put("eligibleOutput",round(eligibleOutput));
        r.put("actualOutput",round(actual));r.put("standardOutput",round(standard));r.put("outputUnit",unit);
        r.put("eligible",eligible);r.put("eligibilityReason",reason.isBlank()?(eligible?"Eligible":"Not eligible"):reason);
        r.put("incentivePercentage",round(incentivePercent));r.put("incentiveAmount",round(amount));
        r.put("policyId",p==null?null:p.getId());r.put("policyName",p==null?"":p.getPolicyName());
        r.put("eligibilityCriteria",p==null?"":p.getEligibilityCriteria());r.put("payoutMethod",p==null?"":p.getPayoutMethod());
        r.put("payable",eligible&&!estimated&&amount>0);
    }

    private void applyGroupedPayouts(List<Map<String,Object>> rows,List<IncentivePolicy> policiesAll) {
        Map<Long,IncentivePolicy> byId=new HashMap<>();for(IncentivePolicy p:policiesAll)byId.put(p.getId(),p);
        Map<String,List<Map<String,Object>>> groups=new LinkedHashMap<>();
        for(Map<String,Object> r:rows) {
            if(!Boolean.TRUE.equals(r.get("eligible")))continue;
            String method=Objects.toString(r.get("payoutMethod"),"");
            if(!Set.of("PER_SHIFT","PER_OPERATOR","TEAM_SHARED","ARTICLE_WISE","SF_PART_WISE").contains(method))continue;
            String policy=Objects.toString(r.get("policyId"),"");
            String key=switch(method) {
                case "PER_SHIFT" -> policy+"|"+r.get("operator")+"|"+r.get("planDate")+"|"+r.get("shift");
                case "PER_OPERATOR" -> policy+"|"+r.get("operator");
                case "TEAM_SHARED" -> policy+"|"+r.get("planDate")+"|"+r.get("shift")+"|"+r.get("article")+"|"+r.get("sfPart");
                case "ARTICLE_WISE" -> policy+"|"+r.get("article");
                default -> policy+"|"+r.get("sfPart");
            };
            groups.computeIfAbsent(method+"|"+key,k->new ArrayList<>()).add(r);
        }
        for(Map.Entry<String,List<Map<String,Object>>> entry:groups.entrySet()) {
            List<Map<String,Object>> group=entry.getValue();Map<String,Object> first=group.get(0);
            Long id;try{id=Long.valueOf(Objects.toString(first.get("policyId")));}catch(Exception ex){continue;}
            IncentivePolicy p=byId.get(id);if(p==null)continue;
            double gross=num(p.getFixedAmount());
            if("TEAM_SHARED".equals(first.get("payoutMethod"))) {
                Map<String,Map<String,Object>> firstByOperator=new LinkedHashMap<>();
                for(Map<String,Object> row:group)firstByOperator.putIfAbsent(Objects.toString(row.get("operator"),""),row);
                double share=firstByOperator.isEmpty()?0:gross/firstByOperator.size();
                Set<Map<String,Object>> payoutRows=Collections.newSetFromMap(new IdentityHashMap<>());
                payoutRows.addAll(firstByOperator.values());
                for(Map<String,Object> row:group) {
                    double amount=payoutRows.contains(row)?share:0d;
                    if(p.getMaxPayout()!=null&&p.getMaxPayout()>0)amount=Math.min(amount,p.getMaxPayout());
                    row.put("incentiveAmount",round(amount));
                    row.put("incentivePercentage",p.getBaseAmount()!=null&&p.getBaseAmount()>0?round(amount/p.getBaseAmount()*100d):0d);
                    row.put("payable",amount>0&&!Boolean.TRUE.equals(row.get("estimated")));
                    row.put("groupPayout",true);
                }
            } else {
                for(int i=0;i<group.size();i++) {
                    Map<String,Object> row=group.get(i);double amount=i==0?gross:0d;
                    if(p.getMaxPayout()!=null&&p.getMaxPayout()>0)amount=Math.min(amount,p.getMaxPayout());
                    row.put("incentiveAmount",round(amount));
                    row.put("incentivePercentage",p.getBaseAmount()!=null&&p.getBaseAmount()>0?round(amount/p.getBaseAmount()*100d):0d);
                    row.put("payable",amount>0&&!Boolean.TRUE.equals(row.get("estimated")));
                    row.put("groupPayout",true);
                }
            }
        }
    }

    private boolean customEligible(String formula,double eff,double actual,double standard,double target) {
        return switch(Objects.toString(formula,"EFFICIENCY_AT_TARGET")) {
            case "OUTPUT_ABOVE_STANDARD" -> actual>standard;
            case "EFFICIENCY_ABOVE_TARGET" -> eff>=target;
            case "ANY_POSITIVE_OUTPUT" -> actual>0;
            default -> eff>=target;
        };
    }
    private double customPayout(IncentivePolicy p,double actual,double standard,double efficiency) {
        return switch(Objects.toString(p.getCustomFormula(),"BASE_AMOUNT_X_EFFICIENCY")) {
            case "ADDITIONAL_METRES_X_RATE" -> Math.max(0,actual-standard)*num(p.getAmountPerUnit());
            case "FIXED_IF_TARGET_MET" -> efficiency>=(p.getTargetEfficiency()==null?100:p.getTargetEfficiency())?num(p.getFixedAmount()):0;
            default -> num(p.getBaseAmount())*efficiency/100d;
        };
    }
    private double slabRate(String rules,double efficiency) {
        double selected=0;
        if(rules==null||rules.isBlank())return 0;
        for(String part:rules.split(",")){String[] pair=part.trim().split(":");if(pair.length!=2)continue;try{double threshold=Double.parseDouble(pair[0].trim()),rate=Double.parseDouble(pair[1].trim());if(efficiency>=threshold&&threshold>=selected)selected=rate;}catch(Exception ignored){}}
        return selected;
    }
    private List<Map<String,Object>> buildOperatorSummary(List<Map<String,Object>> rows) {
        Map<String,Map<String,Object>> byOp=new LinkedHashMap<>();
        for(Map<String,Object> r:rows) {
            String op=Objects.toString(r.get("operator"),"").trim();
            if(op.isBlank()) op="Unassigned";
            String key=op.toLowerCase(Locale.ROOT);
            Map<String,Object> agg=byOp.get(key);
            if(agg==null) {
                agg=new LinkedHashMap<>();
                agg.put("operator",op);
                agg.put("recordCount",0);
                agg.put("eligibleCount",0);
                agg.put("payableCount",0);
                agg.put("falzoniOutputMeters",0d);
                agg.put("cuttingOutputPieces",0d);
                agg.put("totalRunMinutes",0d);
                agg.put("idleWithReasonMinutes",0d);
                agg.put("idleWithoutReasonMinutes",0d);
                agg.put("chargeableIdleWithoutReasonMinutes",0d);
                agg.put("grossIncentive",0d);
                agg.put("damageDeduction",0d);
                agg.put("idleLossDeduction",0d);
                agg.put("totalNetPayout",0d);
                byOp.put(key,agg);
            }
            agg.put("recordCount",((Number)agg.get("recordCount")).intValue()+1);
            if(Boolean.TRUE.equals(r.get("eligible"))) agg.put("eligibleCount",((Number)agg.get("eligibleCount")).intValue()+1);
            if(Boolean.TRUE.equals(r.get("payable"))) agg.put("payableCount",((Number)agg.get("payableCount")).intValue()+1);
            agg.put("falzoniOutputMeters",round(num(agg.get("falzoniOutputMeters"))+num(r.get("lengthMeters"))));
            agg.put("cuttingOutputPieces",round(num(agg.get("cuttingOutputPieces"))+num(r.get("quantity"))));
            agg.put("totalRunMinutes",round(num(agg.get("totalRunMinutes"))+num(r.get("runMinutes"))));
            agg.put("idleWithReasonMinutes",round(num(agg.get("idleWithReasonMinutes"))+num(r.get("idleWithReasonMinutes"))));
            agg.put("idleWithoutReasonMinutes",round(num(agg.get("idleWithoutReasonMinutes"))+num(r.get("idleWithoutReasonMinutes"))));
            agg.put("chargeableIdleWithoutReasonMinutes",round(num(agg.get("chargeableIdleWithoutReasonMinutes"))+num(r.get("chargeableIdleWithoutReasonMinutes"))));
            agg.put("grossIncentive",round(num(agg.get("grossIncentive"))+num(r.get("grossIncentive"))));
            agg.put("damageDeduction",round(num(agg.get("damageDeduction"))+num(r.get("damageDeduction"))));
            agg.put("idleLossDeduction",round(num(agg.get("idleLossDeduction"))+num(r.get("idleLossDeduction"))));
            agg.put("totalNetPayout",round(num(agg.get("totalNetPayout"))+num(r.get("incentiveAmount"))));
        }
        return new ArrayList<>(byOp.values());
    }

    private IncentivePolicy from(Map<String,Object>b,String user) {
        IncentivePolicy p=new IncentivePolicy(str(b,"policyName"),str(b,"eligibilityCriteria"),str(b,"payoutMethod"),
            LocalDate.parse(str(b,"effectiveFrom")),blank(str(b,"effectiveTo"))?null:LocalDate.parse(str(b,"effectiveTo")),
            blank(str(b,"section"))?"FALZONI":str(b,"section"),dbl(b,"basicIncentive"),dbl(b,"minimumOutput"),dbl(b,"damageDeductionRate"),
            dbl(b,"targetEfficiency"),dbl(b,"fixedAmount"),dbl(b,"amountPerUnit"),dbl(b,"baseAmount"),dbl(b,"percentageOfBase"),
            dbl(b,"amountPerPoint"),dbl(b,"maxPayout"),str(b,"slabRules"),str(b,"customFormula"),user);
        p.setIdleDeductionRate(dbl(b,"idleDeductionRate"));
        return p;
    }
    private String validate(Map<String,Object>b) {
        for(String k:List.of("policyName","eligibilityCriteria","payoutMethod","effectiveFrom"))if(blank(str(b,k)))return "Missing required field: "+k;
        if(!ELIGIBILITY.contains(str(b,"eligibilityCriteria")))return "Invalid eligibility criterion.";
        if(!PAYOUTS.contains(str(b,"payoutMethod")))return "Invalid payout method.";
        if(!Set.of("FALZONI","CUTTING","BOTH").contains(blank(str(b,"section"))?"FALZONI":str(b,"section")))return "Invalid section.";
        try{LocalDate from=LocalDate.parse(str(b,"effectiveFrom"));if(!blank(str(b,"effectiveTo"))&&LocalDate.parse(str(b,"effectiveTo")).isBefore(from))return "Effective To cannot be before Effective From.";}catch(Exception ex){return "Enter valid effective dates.";}
        for(String k:List.of("basicIncentive","minimumOutput","damageDeductionRate","idleDeductionRate","targetEfficiency","fixedAmount","amountPerUnit","baseAmount","percentageOfBase","amountPerPoint","maxPayout")){Double v=dbl(b,k);if(v!=null&&(!Double.isFinite(v)||v<0))return k+" must be zero or greater.";}
        return null;
    }
    private Map<String,Object> view(IncentivePolicy p){Map<String,Object>m=new LinkedHashMap<>();m.put("id",p.getId());m.put("policyName",p.getPolicyName());m.put("eligibilityCriteria",p.getEligibilityCriteria());m.put("payoutMethod",p.getPayoutMethod());m.put("effectiveFrom",p.getEffectiveFrom());m.put("effectiveTo",p.getEffectiveTo());m.put("active",p.isActive());m.put("section",p.getSection());m.put("basicIncentive",p.getBasicIncentive());m.put("minimumOutput",p.getMinimumOutput());m.put("damageDeductionRate",p.getDamageDeductionRate());m.put("idleDeductionRate",p.getIdleDeductionRate());m.put("targetEfficiency",p.getTargetEfficiency());m.put("fixedAmount",p.getFixedAmount());m.put("amountPerUnit",p.getAmountPerUnit());m.put("baseAmount",p.getBaseAmount());m.put("percentageOfBase",p.getPercentageOfBase());m.put("amountPerPoint",p.getAmountPerPoint());m.put("maxPayout",p.getMaxPayout());m.put("slabRules",p.getSlabRules());m.put("customFormula",p.getCustomFormula());m.put("createdBy",p.getCreatedBy());m.put("createdAt",p.getCreatedAt());return m;}
    private ResponseEntity<?> forbidden(){return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error","Only Admin users can configure incentive policies."));}
    private boolean isAdmin(Authentication a){return a!=null&&a.getAuthorities().stream().anyMatch(x->"ROLE_ADMIN".equals(x.getAuthority()));}
    private String str(Map<String,Object>m,String k){return Objects.toString(m.get(k),"").trim();}
    private boolean blank(String s){return s==null||s.isBlank();}
    private Double dbl(Map<String,Object>m,String k){Object v=m.get(k);if(v==null||v.toString().isBlank())return null;try{return Double.valueOf(v.toString());}catch(Exception e){return null;}}
    private double num(Object v){try{return v==null?0d:Double.parseDouble(v.toString());}catch(Exception e){return 0d;}}
    private double round(double v){return Math.round(v*100d)/100d;}
}
