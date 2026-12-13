package in.wmes.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "time_study_standards", indexes = {
    @Index(name = "idx_time_study_article_part", columnList = "article_code,part_type,part_name")
})
public class TimeStudyStandard {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "article_code", nullable = false, length = 180) private String articleCode;
    @Column(name = "part_type", nullable = false, length = 20) private String partType;
    @Column(name = "part_name", nullable = false, length = 200) private String partName;
    // Legacy columns retained so existing installations upgrade without dropping data.
    @Column(name = "standard_length_mm", nullable = false) private double standardLengthMm;
    @Column(name = "standard_seconds", nullable = false) private double standardSeconds;
    @Column(name = "rate_mm_per_second", nullable = false) private double rateMmPerSecond;
    @Column(name = "rate_unit", nullable = false, length = 20) private String rateUnit;
    // Nullable for rows created by the earlier length/time version.
    @Column(name = "entered_rate_value") private Double enteredRateValue;
    @Column(nullable = false) private boolean active = true;
    @Column(name = "created_at", nullable = false) private LocalDateTime createdAt = LocalDateTime.now();
    @Column(name = "updated_at", nullable = false) private LocalDateTime updatedAt = LocalDateTime.now();
    protected TimeStudyStandard() {}
    public TimeStudyStandard(String articleCode, String partType, String partName, double rateValue, String unit, double factor) {
        update(articleCode, partType, partName, rateValue, unit, factor);
    }
    public void update(String articleCode, String partType, String partName, double rateValue, String unit, double factor) {
        this.articleCode = articleCode.trim();
        this.partType = partType.trim().toUpperCase();
        this.partName = partName.trim();
        this.enteredRateValue = rateValue;
        this.rateUnit = unit;
        this.rateMmPerSecond = rateValue * factor;
        // Keep the legacy non-null columns populated for backward schema compatibility.
        this.standardLengthMm = this.rateMmPerSecond;
        this.standardSeconds = 1d;
        this.updatedAt = LocalDateTime.now();
    }
    public void deactivate() { this.active = false; this.updatedAt = LocalDateTime.now(); }
    public Long getId(){return id;} public String getArticleCode(){return articleCode;} public String getPartType(){return partType;}
    public String getPartName(){return partName;} public double getStandardLengthMm(){return standardLengthMm;}
    public double getStandardSeconds(){return standardSeconds;} public double getRateMmPerSecond(){return rateMmPerSecond;}
    public String getRateUnit(){return rateUnit;} public Double getEnteredRateValue(){return enteredRateValue;} public boolean isActive(){return active;}
    public LocalDateTime getCreatedAt(){return createdAt;} public LocalDateTime getUpdatedAt(){return updatedAt;}
}
