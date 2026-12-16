package com.example.aptis.rapid;

import com.example.aptis.repository.QuestionRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVPrinter;
import org.apache.commons.csv.CSVRecord;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.util.*;
import static com.example.aptis.rapid.RapidDtos.*;
import static com.example.aptis.rapid.RapidLessonService.require;

@Service
@RequiredArgsConstructor
public class RapidCsvService {
    enum Mode { ADD, UPDATE, UPSERT, SKIP }
    public record ImportRequest(@NotBlank @Size(max = 8_000_000) String csv, Map<String, String> mapping,
                                String skill, Integer part, Mode mode, boolean overwriteMissing, boolean publish) {}
    public record Entry(long row, Long id, String title, String action, String error) {}
    public record Report(int total, int success, int failed, int added, int updated, int skipped,
                         List<String> headers, List<Entry> entries, int orderingRows) {}
    private static final List<String> HEADERS = List.of("id", "revision", "skill", "part", "title", "title_vi",
            "exam_version", "identifier", "status", "priority", "display_order", "complete", "instructions",
            "summary", "key_en", "key_vi", "mnemonic", "audio_url", "transcript", "transcript_translation",
            "translation", "explanation", "image_url", "document_json", "source_questions_json");
    private static final Map<String, String> FIELDS = Map.ofEntries(
            Map.entry("title_vi", "titleVi"), Map.entry("exam_version", "examVersion"), Map.entry("identifier", "identifier"),
            Map.entry("instructions", "instructions"), Map.entry("summary", "summary"), Map.entry("key_en", "keyEn"),
            Map.entry("key_vi", "keyVi"), Map.entry("mnemonic", "mnemonic"), Map.entry("audio_url", "audioUrl"),
            Map.entry("transcript", "transcript"), Map.entry("transcript_translation", "transcriptTranslation"),
            Map.entry("translation", "translation"), Map.entry("explanation", "explanation"), Map.entry("image_url", "imageUrl"));
    private final RapidLessonRepository lessons;
    private final RapidLessonService service;
    private final RapidQuestionFormat format;
    private final QuestionRepository questions;
    private final ObjectMapper json;

    @Transactional(rollbackFor = IOException.class)
    public Report importRows(ImportRequest request, boolean commit) throws IOException {
        String csv = request.csv().replaceFirst("^\\uFEFF", "");
        Mode mode = request.mode() == null ? Mode.ADD : request.mode();
        List<Entry> entries = new ArrayList<>();
        List<RapidLesson> pending = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        int[] lineStarts = java.util.stream.IntStream.range(0, csv.length())
                .filter(index -> csv.charAt(index) == '\n' || csv.charAt(index) == '\r'
                        && (index + 1 == csv.length() || csv.charAt(index + 1) != '\n'))
                .map(index -> index + 1).toArray();
        int added = 0, updated = 0, skipped = 0, failed = 0, orderingRows = 0;
        try (CSVParser parser = CSVParser.parse(csv, CSVFormat.DEFAULT.builder().setHeader()
                .setSkipHeaderRecord(true).setIgnoreEmptyLines(true).setTrim(false).build())) {
            List<String> headers = parser.getHeaderNames();
            require(!headers.isEmpty(), "CSV thiếu tiêu đề cột");
            require(headers.stream().map(this::normalize).distinct().count() == headers.size(), "CSV có tên cột trùng");
            if (request.mapping() != null) request.mapping().forEach((field, header) ->
                    require(header.isBlank() || headers.contains(header), "Không tìm thấy cột " + header + " cho " + field));
            for (CSVRecord record : parser) {
                int pos = Arrays.binarySearch(lineStarts, (int) record.getCharacterPosition());
                long line = pos >= 0 ? pos + 2 : -pos;
                if (record.toList().stream().allMatch(String::isBlank)) continue;
                String title = "";
                Long id = null;
                try {
                    require(record.isConsistent(), "Số cột không khớp tiêu đề CSV");
                    Map<String, String> values = new LinkedHashMap<>();
                    record.toMap().forEach((k, v) -> values.put(normalize(k), v));
                    if (request.mapping() != null) request.mapping().forEach((field, header) -> {
                        if (!header.isBlank()) values.put(normalize(field), record.get(header));
                    });
                    alias(values, "id", "lesson_id");
                    alias(values, "title", "title_en", "topic", "ten_chu_de");
                    alias(values, "audio_url", "audiourl", "audio");
                    alias(values, "transcript", "script_text", "scripttext");
                    alias(values, "exam_version", "version");
                    String rawId = value(values, "id");
                    if (!rawId.isBlank()) id = positive(rawId, "id");
                    title = value(values, "title").strip();
                    RapidLesson current = id == null ? null : lessons.findById(id).orElse(null);
                    require(id == null || current != null, "id: Không tìm thấy bài để cập nhật");
                    String skill = setting(values, "skill", current != null ? current.getSkill() : request.skill(), false);
                    require(skill != null && Set.of("READING", "LISTENING").contains(skill.toUpperCase(Locale.ROOT)), "skill: Chọn Reading hoặc Listening");
                    skill = skill.toUpperCase(Locale.ROOT);
                    int part = integer(setting(values, "part", current != null ? Integer.toString(current.getPart())
                            : Objects.toString(request.part(), ""), false), "part");
                    require(part >= 1 && part <= 4, "part: Phải từ 1 đến 4");
                    ObjectNode patch = value(values, "document_json").isBlank() ? null
                            : service.parse(value(values, "document_json"));
                    // Some external sentence-ordering sets use Part 3. Resolve before duplicate lookup.
                    if (id == null && "READING".equals(skill) && part == 3 && patch != null
                            && patch.path("questions").isArray() && !patch.path("questions").isEmpty()
                            && java.util.stream.StreamSupport.stream(patch.path("questions").spliterator(), false)
                                    .allMatch(q -> "ORDER".equals(q.path("kind").asText()))) {
                        part = 2;
                        orderingRows++;
                    }
                    boolean bankRow = patch == null
                            && List.of("content", "question1", "q1", "statement1", "statements").stream().anyMatch(values::containsKey);
                    if (id == null && bankRow && title.isBlank()) {
                        title = bankTitle(values, skill, part);
                        values.put("title", title);
                    }
                    String importKey = bankRow && id == null ? bankIdentity(values, skill, part, title) : null;
                    if (current == null) {
                        require(!title.isBlank(), "title: Thiếu tên chủ đề");
                        String version = value(values, "exam_version").strip();
                        current = importKey == null ? findByTitle(skill, part, title, version)
                                : lessons.findByImportKey(importKey).orElse(null);
                    }
                    boolean restoring = current != null && current.getDeletedAt() != null;
                    if (current != null && !restoring && (mode == Mode.SKIP || mode == Mode.ADD)) {
                        if (mode == Mode.ADD) throw new IllegalArgumentException("id/title: Bài đã tồn tại");
                        entries.add(new Entry(line, current.getId(), title, "SKIPPED", null));
                        skipped++;
                        continue;
                    }
                    require(mode != Mode.UPDATE || id != null, "id: Chế độ cập nhật yêu cầu ID bài");
                    require(mode != Mode.UPSERT || current == null || restoring || id != null,
                            "id: Bài đã tồn tại. Thêm ID bài để cập nhật chính xác.");
                    if (current != null && !value(values, "revision").isBlank()) {
                        require(Objects.equals(current.getRevision(), Long.parseLong(value(values, "revision").strip())),
                                "revision: Bài đã thay đổi sau khi xuất CSV");
                    }
                    title = setting(values, "title", current == null ? "" : current.getTitle(), false);
                    String naturalKey = skill + ":" + part + ":" + title.strip().toLowerCase(Locale.ROOT)
                            + ":" + value(values, "exam_version").strip();
                    String identity = current == null ? Objects.requireNonNullElse(importKey, naturalKey) : "id:" + current.getId();
                    if (!seen.add(identity)) {
                        if (mode != Mode.SKIP) throw new IllegalArgumentException("id/title: Bài bị trùng trong tệp");
                        entries.add(new Entry(line, id, title, "SKIPPED", null));
                        skipped++;
                        continue;
                    }
                    ObjectNode doc = current == null ? json.createObjectNode() : service.document(current);
                    if (request.overwriteMissing()) FIELDS.values().forEach(doc::remove);
                    if (patch != null) {
                        merge(doc, patch);
                    } else if (bankRow) {
                        String prefix = "csv-" + UUID.nameUUIDFromBytes(
                                Objects.requireNonNullElse(importKey, identity).getBytes(java.nio.charset.StandardCharsets.UTF_8));
                        ObjectNode imported = format.fromCsv(values, skill, part, prefix);
                        if (!value(values, "question_id").isBlank()) {
                            long sourceId = positive(value(values, "question_id"), "question_id");
                            imported.path("questions").forEach(q -> ((ObjectNode) q).put("sourceId", sourceId));
                        }
                        merge(doc, imported);
                    }
                    FIELDS.forEach((column, key) -> {
                        if (values.containsKey(column)) doc.put(key, value(values, column));
                    });
                    if (!doc.has("questions")) doc.putArray("questions");
                    String status = request.publish() ? "PUBLISHED"
                            : setting(values, "status", current == null || request.overwriteMissing() ? "DRAFT" : current.getStatus(), false);
                    String priority = setting(values, "priority", current == null || request.overwriteMissing() ? "NONE" : current.getPriority(), false);
                    if (!value(values, "fire_level").isBlank() && value(values, "priority").isBlank()) {
                        priority = switch (value(values, "fire_level").strip()) {
                            case "0" -> "NONE";
                            case "1" -> "LOW";
                            case "2" -> "MEDIUM";
                            case "3" -> "HIGH";
                            default -> throw new IllegalArgumentException("fire_level: Chọn mức từ 0 đến 3");
                        };
                    }
                    int order = integer(setting(values, "display_order", current == null || request.overwriteMissing()
                            ? "0" : Integer.toString(current.getDisplayOrder()), false), "display_order");
                    String complete = setting(values, "complete", Boolean.toString(current != null && !request.overwriteMissing() && current.isComplete()), false);
                    require(Set.of("true", "false").contains(complete.toLowerCase(Locale.ROOT)), "complete: phải là true hoặc false");
                    Save save = new Save(null, skill, part, title, status.toUpperCase(Locale.ROOT), priority.toUpperCase(Locale.ROOT),
                            order, Boolean.parseBoolean(complete), doc);
                    RapidLesson target = current == null ? new RapidLesson() : current;
                    service.apply(commit ? target : new RapidLesson(), save);
                    if (commit) {
                        if (current == null) target.setImportKey(importKey != null ? importKey
                                : UUID.nameUUIDFromBytes(naturalKey.getBytes(java.nio.charset.StandardCharsets.UTF_8)).toString());
                        if (restoring) target.setDeletedAt(null);
                        pending.add(target);
                    }
                    String action = restoring ? "RESTORED" : current == null ? "ADDED" : "UPDATED";
                    entries.add(new Entry(line, current == null ? null : current.getId(), title, action, null));
                    if (current == null) added++; else updated++;
                } catch (IllegalArgumentException ex) {
                    entries.add(new Entry(line, id, title, "FAILED", ex.getMessage()));
                    failed++;
                }
            }
            require(!entries.isEmpty(), "CSV không có dòng dữ liệu");
            if (commit) lessons.saveAllAndFlush(pending);
            return new Report(entries.size(), added + updated, failed, added, updated, skipped, headers, entries, orderingRows);
        }
    }

    private RapidLesson findByTitle(String skill, int part, String title, String version) {
        return lessons.findFirstBySkillAndPartAndTitleIgnoreCaseAndExamVersionAndDeletedAtIsNullOrderByIdAsc(skill, part, title, version)
                .or(() -> lessons.findFirstBySkillAndPartAndTitleIgnoreCaseAndExamVersionAndDeletedAtIsNotNullOrderByDeletedAtDescIdDesc(
                        skill, part, title, version)).orElse(null);
    }

    private String bankIdentity(Map<String, String> row, String skill, int part, String title) {
        List<String> identity = new ArrayList<>(List.of(skill, Integer.toString(part), title.toLowerCase(Locale.ROOT),
                value(row, "exam_version").strip()));
        String sourceId = value(row, "question_id");
        if (!sourceId.isBlank()) identity.add(sourceId.strip());
        else {
            for (String key : List.of("content", "question1", "question2", "q1", "q2", "statement1",
                    "statement2", "statement3", "statement4", "statements", "script_text", "transcript", "audio_url"))
                identity.add(value(row, key).strip());
        }
        return UUID.nameUUIDFromBytes(String.join("\n", identity).getBytes(java.nio.charset.StandardCharsets.UTF_8)).toString();
    }

    private String bankTitle(Map<String, String> row, String skill, int part) {
        String content = value(row, "content").strip();
        if (content.startsWith("{")) {
            JsonNode template = service.parse(content);
            content = template.path("topic").asText(template.path("instructions").asText());
        }
        if (content.isBlank()) content = value(row, "question1").strip();
        if (content.isBlank()) content = value(row, "q1").strip();
        if (content.isBlank()) content = skill + " Part " + part;
        return content.substring(0, Math.min(content.length(), 150)).strip();
    }

    private void merge(ObjectNode target, ObjectNode patch) {
        patch.fields().forEachRemaining(field -> {
            String name = field.getKey();
            JsonNode next = field.getValue();
            JsonNode previous = target.path(name);
            if (Set.of("questions", "options").contains(name) && next.isArray() && previous.isArray()) {
                Map<String, ObjectNode> existing = new LinkedHashMap<>();
                previous.forEach(q -> existing.put(q.path("id").asText(), (ObjectNode) q));
                Set<String> batch = new HashSet<>();
                next.forEach(question -> {
                    require(question instanceof ObjectNode, name + ": Dữ liệu phải là đối tượng");
                    String id = question.path("id").asText();
                    require(!id.isBlank() && batch.add(id), name + ".id: ID thiếu hoặc trùng");
                    ObjectNode old = existing.get(id);
                    if (old == null) existing.put(id, ((ObjectNode) question).deepCopy());
                    else merge(old, (ObjectNode) question);
                });
                ArrayNode merged = target.putArray(name);
                existing.values().forEach(merged::add);
            } else if (previous instanceof ObjectNode old && next instanceof ObjectNode update) {
                merge(old, update);
            } else target.set(name, next.deepCopy());
        });
    }

    @Transactional(readOnly = true)
    public String exportRows(Selection selection) throws IOException {
        List<RapidLesson> items = service.selected(selection);
        Map<Long, ObjectNode> documents = new LinkedHashMap<>();
        Set<Long> sourceIds = new HashSet<>();
        for (RapidLesson lesson : items) {
            ObjectNode doc = service.document(lesson);
            documents.put(lesson.getId(), doc);
            sourceIds.addAll(sourceIds(doc));
        }
        Map<Long, ObjectNode> sources = new HashMap<>();
        List<Long> ids = new ArrayList<>(sourceIds);
        for (int i = 0; i < ids.size(); i += 500)
            questions.findRapidSources(ids.subList(i, Math.min(i + 500, ids.size())))
                    .forEach(q -> sources.put(q.getId(), format.original(q)));
        StringBuilder output = new StringBuilder("\uFEFF");
        try (CSVPrinter csv = new CSVPrinter(output, CSVFormat.DEFAULT)) {
            csv.printRecord(HEADERS);
            for (RapidLesson item : items) {
                ObjectNode doc = documents.get(item.getId());
                List<Object> row = new ArrayList<>(List.of(item.getId(), item.getRevision(), item.getSkill(), item.getPart(),
                        item.getTitle(), doc.path("titleVi").asText(), doc.path("examVersion").asText(),
                        doc.path("identifier").asText(), item.getStatus(), item.getPriority(), item.getDisplayOrder(), item.isComplete()));
                for (String header : HEADERS.subList(12, HEADERS.indexOf("document_json")))
                    row.add(doc.path(FIELDS.get(header)).asText(""));
                row.add(doc.toString());
                ArrayNode original = json.createArrayNode();
                sourceIds(doc).forEach(id -> { if (sources.containsKey(id)) original.add(sources.get(id)); });
                row.add(original.toString());
                csv.printRecord(row);
            }
        }
        return output.toString();
    }

    private Set<Long> sourceIds(ObjectNode doc) {
        Set<Long> ids = new LinkedHashSet<>();
        doc.path("questions").forEach(q -> { if (q.path("sourceId").isIntegralNumber()) ids.add(q.path("sourceId").asLong()); });
        return ids;
    }

    private String normalize(String name) {
        return name.strip().toLowerCase(Locale.ROOT).replaceAll("[ -]+", "_");
    }

    private void alias(Map<String, String> values, String field, String... alternatives) {
        if (values.containsKey(field)) return;
        for (String key : alternatives) if (values.containsKey(key)) { values.put(field, values.get(key)); return; }
    }

    private String value(Map<String, String> values, String key) { return values.getOrDefault(key, ""); }

    private String setting(Map<String, String> values, String key, String fallback, boolean overwrite) {
        String input = value(values, key).strip();
        return !input.isEmpty() || overwrite ? input : fallback;
    }

    private int integer(String value, String field) {
        try { return Integer.parseInt(value); }
        catch (NumberFormatException ex) { throw new IllegalArgumentException(field + ": Phải là số nguyên"); }
    }

    private long positive(String value, String field) {
        try {
            long result = Long.parseLong(value.strip());
            require(result > 0, field + ": Phải là số dương");
            return result;
        } catch (NumberFormatException ex) { throw new IllegalArgumentException(field + ": ID không hợp lệ"); }
    }
}
