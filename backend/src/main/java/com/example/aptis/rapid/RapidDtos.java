package com.example.aptis.rapid;

import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.validation.constraints.*;
import java.time.LocalDateTime;
import java.util.List;

public final class RapidDtos {
    private RapidDtos() {}

    public record Filters(String skill, Integer part, String status, String priority, Boolean complete,
                          String query, String updatedFrom, String updatedTo, Boolean trash) {}
    public record Row(Long id, Long revision, String skill, int part, String title, String examVersion,
                      String status, String priority, int displayOrder, boolean complete, int questionCount,
                      LocalDateTime updatedAt, boolean deleted) {}
    public record Stats(long lessons, long questions, long published, long hidden, long incomplete) {}
    public record Listing(List<Row> rows, long total, Stats stats) {}
    public record Lesson(Row row, ObjectNode document) {}
    public record Save(Long revision, @Pattern(regexp = "READING|LISTENING") @NotNull String skill,
                       @Min(1) @Max(4) int part, @NotBlank @Size(max = 255) String title,
                       @Pattern(regexp = "DRAFT|PUBLISHED|HIDDEN|NEEDS_UPDATE") @NotNull String status,
                       @Pattern(regexp = "HIGH|MEDIUM|LOW|NONE") @NotNull String priority,
                       @Min(0) int displayOrder, boolean complete, @NotNull ObjectNode document) {}
    public record Selection(List<@Positive Long> ids, Filters filters) {}
    public record Bulk(@NotNull Selection selection,
                       @Pattern(regexp = "TRASH|RESTORE|PURGE|DUPLICATE|STATUS|PRIORITY|COMPLETE|ORDER|AUDIO")
                       @NotNull String action, String value, String replacement, boolean confirmPermanent,
                       @Positive Integer expectedCount) {}
    public record Progress(@NotBlank @Size(max = 120) String questionId,
                           @NotEmpty @Size(max = 100) List<@NotBlank @Size(max = 120) String> answerIds, boolean keyOrder) {}
}
