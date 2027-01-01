package com.skills.fc.model;

import com.skills.fc.exception.OutOfStockException;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Getter @Setter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class MenuItem {
    @Id @GeneratedValue
    UUID menuItemId;

    private String name;
    private String description;
    @Column(precision = 19, scale = 2)
    private BigDecimal unitPrice;
    private int availableQuantity;

    @Version  // Optimistic locking
    int version;

    public MenuItem(String name, BigDecimal unitPrice) {
        this.name = name;
        this.unitPrice = unitPrice;
    }

    /** Call with the row locked; the lock, not this method, is what prevents overselling. */
    public void reduceStock(int requiredQty) throws OutOfStockException {
        if(availableQuantity < requiredQty) {
            throw new OutOfStockException(menuItemId.toString(), availableQuantity, requiredQty);
        }
        this.availableQuantity -= requiredQty;
    }
}
