package com.example.aptis.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import lombok.Getter;
import lombok.Setter;

@Entity
@Getter
@Setter
public class ListeningTipTable {
    @Id
    private String slug;

    @Column(nullable = false, columnDefinition = "LONGTEXT")
    private String content;
}
