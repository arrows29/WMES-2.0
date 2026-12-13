package in.wmes.domain;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name="excess_allocations", indexes={@Index(name="idx_excess_alloc_stock", columnList="excess_stock_id"), @Index(name="idx_excess_alloc_shortage", columnList="shortage_id")})
public class ExcessAllocation {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    @Column(name="shortage_id", nullable=false) private Long shortageId;
    @Column(name="excess_stock_id", nullable=false) private Long excessStockId;
    @Column(nullable=false) private double sourceQuantity;
    @Column(nullable=false) private double coveredShortageQuantity;
    @Column(nullable=false) private LocalDateTime createdAt=LocalDateTime.now();
    protected ExcessAllocation() {}
    public ExcessAllocation(Long shortageId, Long excessStockId, double sourceQuantity, double coveredShortageQuantity) { this.shortageId=shortageId; this.excessStockId=excessStockId; this.sourceQuantity=sourceQuantity; this.coveredShortageQuantity=coveredShortageQuantity; }
    public Long getId(){return id;} public Long getShortageId(){return shortageId;} public Long getExcessStockId(){return excessStockId;} public double getSourceQuantity(){return sourceQuantity;} public double getCoveredShortageQuantity(){return coveredShortageQuantity;}
}
