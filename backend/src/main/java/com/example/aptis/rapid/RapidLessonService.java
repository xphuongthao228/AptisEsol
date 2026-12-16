package com.example.aptis.rapid;

import com.example.aptis.exception.ResourceNotFoundException;
import com.example.aptis.repository.QuestionRepository;
import com.example.aptis.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Tuple;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.validation.Validator;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;
import static com.example.aptis.rapid.RapidDtos.*;

@Service
@RequiredArgsConstructor
public class RapidLessonService {
    private static final Sort ORDER = Sort.by("priority", "displayOrder").and(Sort.by(Sort.Direction.DESC, "updatedAt", "id"));
    private final RapidLessonRepository lessons;
    private final RapidProgressRepository progress;
    private final QuestionRepository bank;
    private final UserRepository users;
    private final EntityManager em;
    private final ObjectMapper json;
    private final Validator validator;

    @Transactional(readOnly = true)
    public Listing list(Filters filters, int page, int size) {
        require(page >= 0 && (size == 0 || Set.of(10, 20, 50, 100).contains(size)), "Invalid pagination");
        Specification<RapidLesson> filter = spec(filters);
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<Tuple> query = cb.createTupleQuery();
        Root<RapidLesson> r = query.from(RapidLesson.class);
        query.multiselect(r.get("id"), r.get("revision"), r.get("skill"), r.get("part"), r.get("title"),
                r.get("examVersion"), r.get("status"), r.get("priority"), r.get("displayOrder"), r.get("complete"),
                r.get("questionCount"), r.get("updatedAt"), r.get("deletedAt"));
        query.where(filter.toPredicate(r, query, cb));
        var priority = cb.<String, Integer>selectCase(r.get("priority"))
                .when("HIGH", 0).when("MEDIUM", 1).when("LOW", 2).otherwise(3);
        query.orderBy(cb.asc(priority), cb.asc(r.get("displayOrder")), cb.desc(r.get("updatedAt")), cb.desc(r.get("id")));
        var result = em.createQuery(query);
        if (size > 0) result.setFirstResult(Math.multiplyExact(page, size)).setMaxResults(size);
        List<Row> rows = result.getResultList().stream().map(t -> new Row(t.get(0, Long.class), t.get(1, Long.class),
                t.get(2, String.class), t.get(3, Integer.class), t.get(4, String.class), t.get(5, String.class),
                t.get(6, String.class), t.get(7, String.class), t.get(8, Integer.class), t.get(9, Boolean.class),
                t.get(10, Integer.class), t.get(11, LocalDateTime.class), t.get(12) != null)).toList();

        CriteriaQuery<Tuple> statsQuery = cb.createTupleQuery();
        Root<RapidLesson> s = statsQuery.from(RapidLesson.class);
        statsQuery.multiselect(cb.count(s), cb.sumAsLong(s.get("questionCount")), countIf(cb, cb.equal(s.get("status"), "PUBLISHED")),
                countIf(cb, cb.equal(s.get("status"), "HIDDEN")), countIf(cb, cb.isFalse(s.get("complete"))));
        statsQuery.where(filter.toPredicate(s, statsQuery, cb));
        Tuple stats = em.createQuery(statsQuery).getSingleResult();
        Stats totals = new Stats(number(stats, 0), number(stats, 1), number(stats, 2), number(stats, 3), number(stats, 4));
        return new Listing(rows, totals.lessons(), totals);
    }

    private Expression<Long> countIf(CriteriaBuilder cb, Predicate condition) {
        return cb.sum(cb.<Long>selectCase().when(condition, 1L).otherwise(0L));
    }

    private long number(Tuple tuple, int index) {
        return tuple.get(index) instanceof Number n ? n.longValue() : 0;
    }

    private Specification<RapidLesson> spec(Filters f) {
        return (r, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(Boolean.TRUE.equals(f.trash()) ? cb.isNotNull(r.get("deletedAt")) : cb.isNull(r.get("deletedAt")));
            if (f.skill() != null && !f.skill().isBlank()) predicates.add(cb.equal(r.get("skill"), f.skill()));
            if (f.part() != null) predicates.add(cb.equal(r.get("part"), f.part()));
            if (f.status() != null && !f.status().isBlank()) predicates.add(cb.equal(r.get("status"), f.status()));
            if (f.priority() != null && !f.priority().isBlank()) predicates.add(cb.equal(r.get("priority"), f.priority()));
            if (f.complete() != null) predicates.add(cb.equal(r.get("complete"), f.complete()));
            if (f.updatedFrom() != null && !f.updatedFrom().isBlank())
                predicates.add(cb.greaterThanOrEqualTo(r.get("updatedAt"), date(f.updatedFrom()).atStartOfDay()));
            if (f.updatedTo() != null && !f.updatedTo().isBlank())
                predicates.add(cb.lessThan(r.get("updatedAt"), date(f.updatedTo()).plusDays(1).atStartOfDay()));
            if (f.query() != null && !f.query().isBlank()) {
                String term = f.query().strip().toLowerCase(Locale.ROOT);
                String pattern = "%" + term.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
                Predicate text = cb.like(cb.lower(r.get("searchText")), pattern, '!');
                try { text = cb.or(text, cb.equal(r.get("id"), Long.parseLong(term))); }
                catch (NumberFormatException ignored) { /* Search text only. */ }
                predicates.add(text);
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private LocalDate date(String text) {
        try { return LocalDate.parse(text); }
        catch (RuntimeException ex) { throw new IllegalArgumentException("Ngày lọc phải có dạng YYYY-MM-DD"); }
    }

    @Transactional(readOnly = true)
    public Lesson detail(long id) {
        RapidLesson lesson = find(id);
        return new Lesson(row(lesson), document(lesson));
    }

    @Transactional(readOnly = true)
    public Lesson forLearner(long id) {
        RapidLesson lesson = published(id);
        return new Lesson(row(lesson), document(lesson));
    }

    @Transactional
    public Lesson save(Long id, Save input) {
        RapidLesson lesson = id == null ? new RapidLesson() : active(id);
        if (id != null && !Objects.equals(input.revision(), lesson.getRevision()))
            throw new IllegalArgumentException("Bài đã được thay đổi. Hãy tải lại trước khi lưu.");
        apply(lesson, input);
        return new Lesson(row(lessons.saveAndFlush(lesson)), document(lesson));
    }

    @Transactional
    public int bulk(Bulk command) {
        List<RapidLesson> selected = selected(command.selection());
        require(!selected.isEmpty(), "Chưa chọn bài");
        require(command.expectedCount() == null || command.expectedCount() == selected.size(),
                "Số bài đã thay đổi. Vui lòng tải lại danh sách và xác nhận lại.");
        if ("PURGE".equals(command.action())) require(command.confirmPermanent(), "Cần xác nhận xóa vĩnh viễn");
        if ("AUDIO".equals(command.action())) {
            validateUrl(command.value());
            validateUrl(command.replacement());
            require(command.value() != null && !command.value().isBlank() && command.replacement() != null
                    && !command.replacement().isBlank(), "Cần nhập cả URL cũ và URL mới");
        }
        int affected = 0;
        for (RapidLesson lesson : selected) {
            boolean trashed = lesson.getDeletedAt() != null;
            require(trashed == Set.of("RESTORE", "PURGE").contains(command.action()), "Thao tác không phù hợp với trạng thái bài");
            switch (command.action()) {
                case "TRASH" -> lesson.setDeletedAt(LocalDateTime.now());
                case "RESTORE" -> lesson.setDeletedAt(null);
                case "PURGE" -> {
                    progress.deleteByLessonId(lesson.getId());
                    lessons.delete(lesson);
                }
                case "DUPLICATE" -> {
                    String title = lesson.getTitle();
                    RapidLesson copy = new RapidLesson();
                    apply(copy, new Save(null, lesson.getSkill(), lesson.getPart(),
                            title.substring(0, Math.min(title.length(), 240)) + " (bản sao)", "DRAFT", lesson.getPriority(),
                            lesson.getDisplayOrder(), lesson.isComplete(), document(lesson)));
                    lessons.save(copy);
                }
                case "STATUS" -> {
                    require(command.value() != null && Set.of("DRAFT", "PUBLISHED", "HIDDEN", "NEEDS_UPDATE").contains(command.value()),
                            "Trạng thái không hợp lệ");
                    if ("PUBLISHED".equals(command.value())) validateDocument(document(lesson), lesson.getSkill(), lesson.getPart(), true);
                    lesson.setStatus(command.value());
                }
                case "PRIORITY" -> {
                    require(command.value() != null && Set.of("HIGH", "MEDIUM", "LOW", "NONE").contains(command.value()),
                            "Mức ưu tiên không hợp lệ");
                    lesson.setPriority(command.value());
                }
                case "COMPLETE" -> {
                    require("true".equals(command.value()) || "false".equals(command.value()), "Trạng thái key không hợp lệ");
                    lesson.setComplete(Boolean.parseBoolean(command.value()));
                }
                case "ORDER" -> {
                    try { lesson.setDisplayOrder(Integer.parseInt(command.value())); }
                    catch (NumberFormatException ex) { throw new IllegalArgumentException("Thứ tự phải là số nguyên"); }
                    require(lesson.getDisplayOrder() >= 0, "Thứ tự phải từ 0");
                }
                case "AUDIO" -> {
                    ObjectNode document = document(lesson);
                    boolean changed = replaceAudio(document, command.value(), command.replacement());
                    if (!changed) continue;
                    lesson.setDocument(document.toString());
                    lesson.setSearchText(searchText(lesson.getTitle(), document));
                }
                default -> throw new IllegalArgumentException("Thao tác không hợp lệ");
            }
            affected++;
        }
        return affected;
    }

    private boolean replaceAudio(JsonNode node, String oldUrl, String newUrl) {
        boolean changed = false;
        if (node instanceof ObjectNode object && oldUrl.equals(object.path("audioUrl").asText())) {
            object.put("audioUrl", newUrl);
            changed = true;
        }
        for (JsonNode child : node) if (child.isContainerNode()) changed |= replaceAudio(child, oldUrl, newUrl);
        return changed;
    }

    @Transactional(readOnly = true)
    public ObjectNode progress(long id, String user) {
        published(id);
        return progress.findByLearnerAndLessonId(learnerId(user), id)
                .map(value -> parse(value.getAnswers())).orElseGet(json::createObjectNode);
    }

    @Transactional
    public ObjectNode submit(long id, String user, Progress input) {
        RapidLesson lesson = published(id);
        Long learner = learnerId(user);
        users.findByIdForUpdate(learner).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy học viên"));
        JsonNode question = null;
        for (JsonNode item : document(lesson).path("questions")) {
            if (input.questionId().equals(item.path("id").asText())) question = item;
        }
        require(question != null, "Không tìm thấy câu hỏi");
        List<String> correctIds = strings(question.path("correctIds"));
        require(!correctIds.isEmpty(), "Câu hỏi chưa có đáp án");
        Set<String> optionIds = new HashSet<>();
        for (JsonNode option : question.path("options")) optionIds.add(option.path("id").asText());
        if (input.keyOrder()) {
            require("READING".equals(lesson.getSkill()) && lesson.getPart() == 2
                    && "ORDER".equals(question.path("kind").asText()), "Bài không hỗ trợ sắp xếp key");
            var keys = java.util.Arrays.stream(document(lesson).path("keyEn").asText().split("→|->"))
                    .map(String::strip).filter(key -> !key.isEmpty()).toList();
            correctIds = java.util.stream.IntStream.range(0, keys.size()).mapToObj(Integer::toString).toList();
            optionIds = new HashSet<>(correctIds);
            require(input.answerIds().size() == keys.size(), "Cần chọn đủ các key");
        }
        require(optionIds.containsAll(input.answerIds()) && new HashSet<>(input.answerIds()).size() == input.answerIds().size(),
                "Lựa chọn không hợp lệ");
        boolean correct = "ORDER".equals(question.path("kind").asText())
                ? correctIds.equals(input.answerIds())
                : new HashSet<>(correctIds).equals(new HashSet<>(input.answerIds()));
        RapidProgress entry = progress.findByLearnerAndLessonId(learner, id).orElseGet(RapidProgress::new);
        entry.setLearner(learner);
        entry.setLessonId(id);
        ObjectNode saved = entry.getAnswers() == null ? json.createObjectNode() : parse(entry.getAnswers());
        saved.put(input.questionId(), correct || saved.path(input.questionId()).asBoolean());
        entry.setAnswers(saved.toString());
        progress.saveAndFlush(entry);
        return json.createObjectNode().put("correct", correct).set("progress", saved);
    }

    private Long learnerId(String email) {
        return users.findByEmailAndDeletedAtIsNull(email)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy học viên")).getId();
    }

    List<RapidLesson> selected(Selection selection) {
        if (selection != null && selection.filters() != null)
            return lessons.findAll(spec(selection.filters()), ORDER);
        require(selection != null && selection.ids() != null, "Cần chọn bài hoặc bộ lọc");
        Set<Long> ids = new LinkedHashSet<>(selection.ids());
        require(ids.stream().allMatch(id -> id != null && id > 0), "ID bài không hợp lệ");
        List<RapidLesson> result = lessons.findAllById(ids);
        require(result.size() == ids.size(), "Một số bài không còn tồn tại. Hãy tải lại danh sách.");
        return result;
    }

    RapidLesson find(long id) {
        return lessons.findById(id).orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bài Học Key"));
    }

    private RapidLesson active(long id) {
        RapidLesson lesson = find(id);
        if (lesson.getDeletedAt() != null) throw new ResourceNotFoundException("Bài đang ở thùng rác");
        return lesson;
    }

    private RapidLesson published(long id) {
        RapidLesson lesson = active(id);
        if (!"PUBLISHED".equals(lesson.getStatus())) throw new ResourceNotFoundException("Bài chưa được xuất bản");
        return lesson;
    }

    void apply(RapidLesson lesson, Save input) {
        var issues = validator.validate(input);
        if (!issues.isEmpty()) {
            throw new IllegalArgumentException(issues.stream().map(v -> v.getPropertyPath() + ": " + v.getMessage())
                    .sorted().collect(Collectors.joining(", ")));
        }
        ObjectNode doc = input.document();
        validateDocument(doc, input.skill(), input.part(), "PUBLISHED".equals(input.status()));
        lesson.setSkill(input.skill());
        lesson.setPart(input.part());
        lesson.setTitle(input.title().strip());
        lesson.setStatus(input.status());
        lesson.setPriority(input.priority());
        lesson.setDisplayOrder(input.displayOrder());
        lesson.setComplete(input.complete());
        lesson.setExamVersion(doc.path("examVersion").asText(""));
        lesson.setQuestionCount(doc.path("questions").size());
        lesson.setDocument(doc.toString());
        lesson.setSearchText(searchText(lesson.getTitle(), doc));
    }

    private String searchText(String title, ObjectNode document) {
        StringBuilder text = new StringBuilder(title);
        appendText(text, document);
        return text.toString();
    }

    private void appendText(StringBuilder text, JsonNode value) {
        if (value.isValueNode()) text.append(' ').append(value.asText());
        else for (JsonNode child : value) appendText(text, child);
    }

    private void validateDocument(ObjectNode doc, String skill, int part, boolean publishing) {
        require(doc.toString().length() <= 2_000_000, "Nội dung bài vượt giới hạn");
        textFields(doc, "titleVi", "examVersion", "identifier", "instructions", "summary", "keyEn", "keyVi",
                "mnemonic", "transcript", "transcriptTranslation", "translation", "explanation");
        require(doc.path("examVersion").asText().length() <= 255, "Phiên bản đề tối đa 255 ký tự");
        for (String flag : List.of("shuffleQuestions", "shuffleOptions")) {
            require(!doc.hasNonNull(flag) || doc.path(flag).isBoolean(), flag + " phải là true hoặc false");
        }
        if (doc.hasNonNull("groups")) {
            require(doc.path("groups").isObject(), "groups phải là một đối tượng");
            doc.path("groups").fields().forEachRemaining(entry -> {
                require(entry.getValue().isObject(), "Nhóm dữ liệu không hợp lệ: " + entry.getKey());
                textFields(entry.getValue(), "title", "text", "summary", "key", "mnemonic");
            });
        }
        JsonNode questions = doc.path("questions");
        require(questions.isArray() && questions.size() <= 500, "questions phải là danh sách tối đa 500 câu");
        require(!publishing || !questions.isEmpty(), "Cần ít nhất một câu hỏi để xuất bản");
        Set<String> ids = new HashSet<>();
        Set<Long> sources = new HashSet<>();
        for (JsonNode question : questions) {
            require(question.isObject(), "Câu hỏi phải là một đối tượng");
            String id = question.path("id").asText();
            require(question.path("id").isTextual() && validId(id) && ids.add(id),
                    "ID câu hỏi thiếu, sai định dạng hoặc trùng: " + id);
            require(question.path("text").isTextual() && !question.path("text").asText().isBlank(), "Thiếu nội dung câu " + id);
            require(Set.of("CHOICE", "ORDER").contains(question.path("kind").asText()), "Dạng câu hỏi không hợp lệ: " + id);
            textFields(question, "keyEn", "keyVi", "highlight", "translation", "summary", "explanation",
                    "evidence", "mnemonic", "paragraphKey", "headingKey", "transcript", "transcriptTranslation");
            if (question.hasNonNull("sourceId")) {
                JsonNode source = question.path("sourceId");
                require(source.isIntegralNumber() && source.canConvertToLong() && source.asLong() > 0,
                        "ID câu hỏi gốc không hợp lệ: " + id);
                sources.add(source.asLong());
            }
            JsonNode options = question.path("options");
            require(options.isArray() && options.size() <= 100, "Danh sách lựa chọn không hợp lệ: " + id);
            Set<String> optionIds = new HashSet<>();
            for (JsonNode option : options) {
                String optionId = option.path("id").asText();
                require(option.path("id").isTextual() && validId(optionId) && optionIds.add(optionId) && option.path("text").isTextual()
                        && !option.path("text").asText().isBlank(), "Lựa chọn thiếu hoặc trùng ID: " + id);
                textFields(option, "key", "highlight", "translation");
            }
            List<String> answers = strings(question.path("correctIds"));
            require(question.path("correctIds").isArray() && answers.size() == question.path("correctIds").size()
                    && optionIds.containsAll(answers) && new HashSet<>(answers).size() == answers.size(), "ID đáp án không hợp lệ: " + id);
            require(!publishing || !answers.isEmpty(), "Chưa có đáp án: " + id);
            if ("ORDER".equals(question.path("kind").asText()))
                require(optionIds.size() == answers.size(), "Thứ tự đúng phải chứa đủ lựa chọn: " + id);
        }
        if (publishing && "LISTENING".equals(skill) && (part == 2 || part == 3))
            validateListeningMatching(questions, part);
        if (!sources.isEmpty()) {
            var originals = bank.findRapidSources(sources);
            require(originals.size() == sources.size() && originals.stream()
                    .allMatch(source -> source.getTest().getSkill().getType().name().equals(skill)),
                    "Câu hỏi gốc không tồn tại hoặc sai kỹ năng");
        }
        validateMedia(doc);
    }

    private void validateListeningMatching(JsonNode questions, int part) {
        Map<String, List<JsonNode>> groups = new LinkedHashMap<>();
        questions.forEach(question -> groups.computeIfAbsent(question.path("sourceId").asText("manual"),
                key -> new ArrayList<>()).add(question));
        for (List<JsonNode> block : groups.values()) {
            require(block.size() == 4, part == 2 ? "Listening Part 2 cần đúng 4 người nói mỗi nhóm"
                    : "Listening Part 3 cần đúng 4 phát biểu mỗi nhóm");
            Set<String> used = new HashSet<>();
            Map<String, String> shared = null;
            for (JsonNode question : block) {
                Map<String, String> options = new HashMap<>();
                question.path("options").forEach(option -> options.put(option.path("id").asText(), option.path("text").asText()));
                require(question.path("correctIds").size() == 1, "Mỗi câu ghép phải có đúng một đáp án");
                if (part == 2) {
                    require(options.size() == 6 && (shared == null || shared.equals(options)),
                            "Bốn người nói phải dùng chung 6 lựa chọn");
                    require(used.add(question.path("correctIds").path(0).asText()), "Mỗi đáp án chỉ được dùng cho một người nói");
                    shared = options;
                } else {
                    Set<String> names = options.values().stream().map(value -> value.strip().toLowerCase(Locale.ROOT))
                            .collect(Collectors.toSet());
                    require(options.size() == 3 && names.equals(Set.of("man", "woman", "both")),
                            "Lựa chọn Listening Part 3 phải là Man, Woman và Both");
                }
            }
        }
    }

    private boolean validId(String id) {
        return id.matches("[A-Za-z0-9_.:-]{1,120}");
    }

    private void textFields(JsonNode object, String... fields) {
        for (String field : fields)
            require(!object.hasNonNull(field) || object.path(field).isTextual(), field + " phải là văn bản");
    }

    private void validateMedia(JsonNode node) {
        if (node.isObject()) node.fields().forEachRemaining(entry -> {
            if (Set.of("audioUrl", "imageUrl").contains(entry.getKey()) && !entry.getValue().isNull()) {
                require(entry.getValue().isTextual(), "URL phải là chuỗi");
                validateUrl(entry.getValue().asText());
            }
        });
        for (JsonNode child : node) if (child.isContainerNode()) validateMedia(child);
    }

    private void validateUrl(String value) {
        if (value == null || value.isBlank()) return;
        try {
            URI url = URI.create(value);
            boolean relative = value.startsWith("/") && !value.startsWith("//") && !value.contains("\\");
            require(relative || (url.getHost() != null && Set.of("http", "https").contains(url.getScheme())),
                    "URL phải dùng HTTP(S) hoặc đường dẫn nội bộ");
        } catch (RuntimeException ex) {
            throw new IllegalArgumentException("URL không hợp lệ: " + value);
        }
    }

    static void require(boolean condition, String message) {
        if (!condition) throw new IllegalArgumentException(message);
    }

    private List<String> strings(JsonNode items) {
        List<String> strings = new ArrayList<>();
        items.forEach(item -> { if (item.isTextual()) strings.add(item.asText()); });
        return strings;
    }

    Row row(RapidLesson lesson) {
        return new Row(lesson.getId(), lesson.getRevision(), lesson.getSkill(), lesson.getPart(), lesson.getTitle(),
                lesson.getExamVersion(), lesson.getStatus(), lesson.getPriority(), lesson.getDisplayOrder(), lesson.isComplete(),
                lesson.getQuestionCount(), lesson.getUpdatedAt(), lesson.getDeletedAt() != null);
    }

    ObjectNode document(RapidLesson lesson) {
        return parse(lesson.getDocument());
    }

    ObjectNode parse(String value) {
        try {
            if (json.readTree(value) instanceof ObjectNode object) return object;
        } catch (Exception ex) {
            throw new IllegalArgumentException("JSON không hợp lệ", ex);
        }
        throw new IllegalArgumentException("Dữ liệu JSON phải là một đối tượng");
    }
}
