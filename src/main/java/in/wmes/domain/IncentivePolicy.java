package in.wmes.domain;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "incentive_policies")
public class IncentivePolicy {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable=false, length=120) private String policyName;
    @Column(nullable=false, length=40) private String eligibilityCriteria;
    @Column(nullable=false, length=40) private String payoutMethod;
    @Column(nullable=false) private LocalDate effectiveFrom;
    private LocalDate effectiveTo;
    @Column(nullable=false) private boolean active = false;
    @Column(length=20) private String section = "FALZONI";
    private Double basicIncentive;
    private Double minimumOutput;
    private Double damageDeductionRate;
    private Double idleDeductionRate;
    private Double targetEfficiency;
    private Double fixedAmount;
    private Double amountPerUnit;
    private Double baseAmount;
    private Double percentageOfBase;
    private Double amountPerPoint;
    private Double maxPayout;
    @Column(length=1200) private String slabRules;
    @Column(length=40) private String customFormula;
    @Column(nullable=false, length=80) private String createdBy;
    @Column(nullable=false) private LocalDateTime createdAt = LocalDateTime.now();

    protected IncentivePolicy() {}
    public IncentivePolicy(String policyName, String eligibilityCriteria, String payoutMethod,
            LocalDate effectiveFrom, LocalDate effectiveTo, String section, Double basicIncentive, Double minimumOutput, Double damageDeductionRate, Double targetEfficiency,
            Double fixedAmount, Double amountPerUnit, Double baseAmount, Double percentageOfBase, Double amountPerPoint,
            Double maxPayout, String slabRules, String customFormula, String createdBy) {
        this.policyName=policyName; this.eligibilityCriteria=eligibilityCriteria; this.payoutMethod=payoutMethod;
        this.effectiveFrom=effectiveFrom; this.effectiveTo=effectiveTo; this.section=section; this.basicIncentive=basicIncentive; this.minimumOutput=minimumOutput; this.damageDeductionRate=damageDeductionRate; this.targetEfficiency=targetEfficiency;
        this.fixedAmount=fixedAmount; this.amountPerUnit=amountPerUnit; this.baseAmount=baseAmount; this.percentageOfBase=percentageOfBase;
        this.amountPerPoint=amountPerPoint; this.maxPayout=maxPayout; this.slabRules=slabRules;
        this.customFormula=customFormula; this.createdBy=createdBy;
    }
    public void deactivate(){this.active=false;}
    public void activate(){this.active=true;}
    public Long getId(){return id;} public String getPolicyName(){return policyName;}
    public String getEligibilityCriteria(){return eligibilityCriteria;} public String getPayoutMethod(){return payoutMethod;}
    public LocalDate getEffectiveFrom(){return effectiveFrom;} public LocalDate getEffectiveTo(){return effectiveTo;}
    public boolean isActive(){return active;} public String getSection(){return section;} public Double getBasicIncentive(){return basicIncentive;} public Double getMinimumOutput(){return minimumOutput;} public Double getDamageDeductionRate(){return damageDeductionRate;} public Double getIdleDeductionRate(){return idleDeductionRate;} public void setIdleDeductionRate(Double idleDeductionRate){this.idleDeductionRate=idleDeductionRate;} public Double getTargetEfficiency(){return targetEfficiency;}
    public Double getFixedAmount(){return fixedAmount;} public Double getAmountPerUnit(){return amountPerUnit;}
    public Double getBaseAmount(){return baseAmount;} public Double getPercentageOfBase(){return percentageOfBase;} public Double getAmountPerPoint(){return amountPerPoint;}
    public Double getMaxPayout(){return maxPayout;} public String getSlabRules(){return slabRules;}
    public String getCustomFormula(){return customFormula;} public String getCreatedBy(){return createdBy;}
    public LocalDateTime getCreatedAt(){return createdAt;}
}
