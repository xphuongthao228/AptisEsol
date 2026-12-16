package com.example.aptis.controller;

import com.example.aptis.dto.ApiResponse;
import com.example.aptis.entity.ListeningTipTable;
import com.example.aptis.repository.ListeningTipTableRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/lessons/listening-q15")
@RequiredArgsConstructor
public class ListeningTipsController {
    private static final String SLUG = "listening-q15";
    private final ListeningTipTableRepository tables;
    private final ObjectMapper mapper;

    public record Variant(@Pattern(regexp = "Nam|Nữ") String speaker,
                          @NotNull @Pattern(regexp = "[BMW]( - [BMW]){3}") String key,
                          @NotBlank @Size(max = 2000) String note,
                          @Size(max = 500) String warning, @Size(max = 500) String badge) {}

    public record Topic(@NotBlank @Size(max = 250) String topic, @Size(max = 250) String subtitle,
                        @NotEmpty @Size(max = 2) List<@NotNull @Valid Variant> variants) {
        @AssertTrue
        public boolean isSpeakerCombinationValid() {
            if (variants == null || variants.size() != 2 || variants.stream().anyMatch(java.util.Objects::isNull)) return true;
            return variants.stream().map(Variant::speaker).toList().containsAll(List.of("Nam", "Nữ"));
        }
    }

    public record Tips(@NotEmpty @Size(max = 200) List<@NotNull @Valid Topic> topics) {}

    @GetMapping
    public ApiResponse<Tips> get() throws JsonProcessingException {
        var table = tables.findById(SLUG);
        return ApiResponse.ok(table.isEmpty() ? new Tips(List.of()) : mapper.readValue(table.get().getContent(), Tips.class));
    }

    @PutMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<Tips> save(@Valid @RequestBody Tips tips) throws JsonProcessingException {
        var table = new ListeningTipTable();
        table.setSlug(SLUG);
        table.setContent(mapper.writeValueAsString(tips));
        tables.save(table);
        return ApiResponse.ok(tips);
    }
}
