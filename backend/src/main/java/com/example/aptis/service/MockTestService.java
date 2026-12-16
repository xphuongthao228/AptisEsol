package com.example.aptis.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.example.aptis.dto.MockTestDtos;
import com.example.aptis.entity.MockTest;
import com.example.aptis.enums.TestStatus;
import com.example.aptis.exception.ResourceNotFoundException;
import com.example.aptis.repository.MockTestRepository;
import com.example.aptis.util.TextRepair;
import lombok.RequiredArgsConstructor;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVRecord;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.InputStreamReader;
import java.io.PushbackReader;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class MockTestService {
    private final MockTestRepository mockTests;
    private final ObjectMapper objectMapper;

    public List<MockTestDtos.MockTestResponse> all() {
        return mockTests.findByDeletedAtIsNullOrderByUpdatedAtDesc().stream().map(this::response).toList();
    }

    public List<MockTestDtos.MockTestResponse> published(boolean pro) {
        // Free slots are stable: featuring or editing a test must not change access.
        var ranks = new java.util.HashMap<String, Integer>();
        return mockTests.findByStatusAndDeletedAtIsNullOrderByUpdatedAtDesc(TestStatus.PUBLISHED).stream()
                .sorted(java.util.Comparator.comparingInt(MockTestService::orderNumber)
                        .thenComparing(MockTest::getTitle, String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(MockTest::getId))
                .map(test -> {
                    String skill = test.getSkill().toUpperCase(java.util.Locale.ROOT);
                    if (skill.equals("GRAMMAR_VOCABULARY")) skill = "GRAMMAR";
                    int rank = ranks.merge(skill, 1, Integer::sum);
                    boolean accessible = pro || rank <= 2;
                    return new MockTestDtos.MockTestResponse(test.getId(), test.getExternalId(), test.getSkill(),
                            clean(test.getTitle()), clean(test.getDescription()), clean(test.getQuestions()),
                            accessible ? clean(test.getQuestionData()) : null, clean(test.getMinutes()),
                            test.getStatus(), test.isFeatured(), test.getFireLevel(), test.getUpdatedAt(), accessible, rank, priority(test));
                }).toList();
    }

    private static int orderNumber(MockTest test) {
        var matcher = java.util.regex.Pattern.compile("(?i)(?:test|đề|de|#)\\s*0*(\\d+)")
                .matcher(test.getTitle());
        if (!matcher.find()) return Integer.MAX_VALUE;
        try {
            return Integer.parseInt(matcher.group(1));
        } catch (NumberFormatException ignored) {
            return Integer.MAX_VALUE;
        }
    }

    @Transactional
    public MockTestDtos.MockTestResponse save(MockTestDtos.MockTestRequest request) {
        MockTest mockTest = new MockTest();
        apply(mockTest, request);
        return response(mockTests.save(mockTest));
    }

    @Transactional
    public MockTestDtos.MockTestResponse update(String id, MockTestDtos.MockTestRequest request) {
        MockTest mockTest = findActive(id);
        apply(mockTest, request);
        return response(mockTests.save(mockTest));
    }

    @Transactional
    public void delete(String id) {
        MockTest mockTest = findActive(id);
        mockTest.setDeletedAt(LocalDateTime.now());
        mockTests.save(mockTest);
    }

    private MockTest findActive(String id) {
        MockTest mockTest = findByIdOrExternalId(id);
        if (mockTest.getDeletedAt() != null) throw new ResourceNotFoundException("Mock test not found");
        return mockTest;
    }

    private MockTest findByIdOrExternalId(String id) {
        String value = id == null ? "" : id.trim();
        if (value.isBlank()) throw new ResourceNotFoundException("Mock test not found");
        try {
            return mockTests.findById(Long.parseLong(value))
                    .orElseThrow(() -> new ResourceNotFoundException("Mock test not found"));
        } catch (NumberFormatException ignored) {
            return mockTests.findByExternalIdAndDeletedAtIsNull(value)
                    .orElseThrow(() -> new ResourceNotFoundException("Mock test not found"));
        }
    }

    @Transactional
    public List<MockTestDtos.MockTestResponse> importCsv(MultipartFile file) throws Exception {
        if (file == null || file.isEmpty()) throw new IllegalArgumentException("CSV file is empty");
        List<MockTestDtos.MockTestResponse> imported = new ArrayList<>();
        try (PushbackReader reader = new PushbackReader(new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8), 1)) {
            int firstCharacter = reader.read();
            if (firstCharacter != -1 && firstCharacter != '\uFEFF') reader.unread(firstCharacter);
            Iterable<CSVRecord> parsed = CSVFormat.DEFAULT.builder()
                    .setHeader()
                    .setSkipHeaderRecord(true)
                    .setTrim(true)
                    .build()
                    .parse(reader);
            List<CSVRecord> records = new ArrayList<>();
            for (CSVRecord record : parsed) {
                if (!isBlankCsvRecord(record)) records.add(record);
            }

            if (isQuestionRowsCsv(records)) {
                return importQuestionRowsAsMockTests(records, file.getOriginalFilename());
            }

            for (CSVRecord record : records) {
                try {
                    String externalId = csv(record, "id", "");
                    MockTest mockTest = externalId.isBlank()
                            ? new MockTest()
                            : mockTests.findByExternalIdAndDeletedAtIsNull(externalId).orElseGet(MockTest::new);
                    mockTest.setExternalId(externalId);
                    mockTest.setSkill(parseSkill(csv(record, "skill", "FULL")));
                    mockTest.setTitle(required(record, "title"));
                    mockTest.setDescription(csv(record, "description", ""));
                    mockTest.setQuestions(csv(record, "questions", ""));
                    String questionData = csv(record, "questionData", "");
                    validateQuestionDataJson(questionData);
                    mockTest.setQuestionData(questionData);
                    mockTest.setMinutes(csv(record, "minutes", ""));
                    mockTest.setStatus(TestStatus.PUBLISHED);
                    mockTest.setFeatured(parseBoolean(csv(record, "featured", "false")));
                    imported.add(response(mockTests.save(mockTest)));
                } catch (RuntimeException ex) {
                    throw new IllegalArgumentException("CSV row " + record.getRecordNumber() + " error: " + ex.getMessage(), ex);
                }
            }
        }
        return imported;
    }

    private List<MockTestDtos.MockTestResponse> importQuestionRowsAsMockTests(List<CSVRecord> records, String originalFilename) throws Exception {
        Map<String, List<CSVRecord>> groups = new LinkedHashMap<>();
        String fallbackTitle = titleFromImportFilename(originalFilename);
        String fallbackSkill = skillFromImportFilename(filenameBase(originalFilename));
        for (CSVRecord record : records) {
            String skill = inferSkill(record, fallbackSkill);
            String title = firstNonBlank(
                    csv(record, "mockTitle", ""),
                    csv(record, "testTitle", ""),
                    csv(record, "examTitle", ""),
                    csv(record, "setTitle", ""),
                    fallbackTitle);
            if (title.isBlank()) title = "Đề import - " + skillLabel(skill);
            String key = skill + "::" + title;
            groups.computeIfAbsent(key, ignored -> new ArrayList<>()).add(record);
        }

        List<MockTestDtos.MockTestResponse> imported = new ArrayList<>();
        for (List<CSVRecord> group : groups.values()) {
            CSVRecord first = group.get(0);
            String skill = inferSkill(first, fallbackSkill);
            String title = firstNonBlank(
                    csv(first, "mockTitle", ""),
                    csv(first, "testTitle", ""),
                    csv(first, "examTitle", ""),
                    csv(first, "setTitle", ""),
                    fallbackTitle,
                    "Đề import - " + skillLabel(skill));
            String questionData = questionRowsJson(group, skill);
            String externalId = firstNonBlank(csv(first, "id", ""), externalIdFromImportFilename(originalFilename, skill, questionData), "import-" + slug(skill + "-" + title + "-" + contentHash(questionData)));

            MockTest mockTest = mockTests.findByExternalIdAndDeletedAtIsNull(externalId)
                    .orElseGet(MockTest::new);
            mockTest.setExternalId(externalId);
            mockTest.setSkill(skill);
            mockTest.setTitle(title);
            mockTest.setDescription(firstNonBlank(
                    csv(first, "description", ""),
                    "Đề thi thử được import từ CSV dạng từng câu."));
            mockTest.setQuestions(firstNonBlank(csv(first, "questions", ""), String.valueOf(group.size())));
            mockTest.setQuestionData(questionData);
            mockTest.setMinutes(firstNonBlank(csv(first, "minutes", ""), defaultMinutes(skill)));
            mockTest.setStatus(TestStatus.PUBLISHED);
            mockTest.setFeatured(parseBoolean(csv(first, "featured", "false")));
            imported.add(response(mockTests.save(mockTest)));
        }
        return imported;
    }

    private String questionRowsJson(List<CSVRecord> records, String fallbackSkill) throws Exception {
        ArrayNode rows = objectMapper.createArrayNode();
        for (CSVRecord record : records) {
            ObjectNode row = objectMapper.createObjectNode();
            record.toMap().forEach((key, value) -> {
                String cleaned = value == null ? "" : value.trim();
                if (!cleaned.isBlank()) row.put(key.trim(), cleaned);
            });
            if (!row.hasNonNull("skill")) row.put("skill", inferSkill(record, fallbackSkill));
            if (!row.hasNonNull("part")) {
                String part = csv(record, "exam_part", "").replaceFirst("(?i)^part\\s*", "").trim();
                if (!part.isBlank()) row.put("part", part);
            }
            if (!row.hasNonNull("template")) row.put("template", firstNonBlank(
                    csv(record, "type", ""), templateForSkill(row.path("skill").asText(), csv(record, "part", ""))));
            if (!row.hasNonNull("audioUrl")) {
                String audioUrl = firstNonBlank(
                        flexibleCsv(record, "audioUrl"),
                        flexibleCsv(record, "audio_url"),
                        flexibleCsv(record, "audio"),
                        flexibleCsv(record, "audioLink"),
                        flexibleCsv(record, "linkAudio"),
                        flexibleCsv(record, "link audio"),
                        flexibleCsv(record, "link audio nghe"),
                        flexibleCsv(record, "link nghe"),
                        flexibleCsv(record, "file nghe"),
                        flexibleCsv(record, "url nghe"));
                if (!audioUrl.isBlank()) row.put("audioUrl", extractUrl(audioUrl));
            }
            if (!row.hasNonNull("imageUrl")) {
                String imageUrl = firstNonBlank(
                        flexibleCsv(record, "imageUrl"),
                        flexibleCsv(record, "image_url"),
                        flexibleCsv(record, "image"),
                        flexibleCsv(record, "picture"),
                        flexibleCsv(record, "photo"),
                        flexibleCsv(record, "link anh"),
                        flexibleCsv(record, "link ảnh"),
                        flexibleCsv(record, "url anh"),
                        flexibleCsv(record, "url ảnh"));
                if (!imageUrl.isBlank()) row.put("imageUrl", extractUrl(imageUrl));
            }
            if (!row.hasNonNull("imageUrl2")) {
                String imageUrl2 = firstNonBlank(
                        flexibleCsv(record, "imageUrl2"),
                        flexibleCsv(record, "image_url2"),
                        flexibleCsv(record, "image2"),
                        flexibleCsv(record, "picture2"),
                        flexibleCsv(record, "photo2"),
                        flexibleCsv(record, "link anh 2"),
                        flexibleCsv(record, "link ảnh 2"),
                        flexibleCsv(record, "url anh 2"),
                        flexibleCsv(record, "url ảnh 2"));
                if (!imageUrl2.isBlank()) row.put("imageUrl2", extractUrl(imageUrl2));
            }
            rows.add(row);
        }
        return objectMapper.writeValueAsString(rows);
    }

    private void apply(MockTest mockTest, MockTestDtos.MockTestRequest request) {
        validateQuestionDataJson(request.questionData());
        mockTest.setExternalId(blankToNull(request.externalId()));
        mockTest.setSkill(parseSkill(request.skill()));
        mockTest.setTitle(request.title());
        mockTest.setDescription(request.description());
        mockTest.setQuestions(request.questions());
        mockTest.setQuestionData(request.questionData());
        mockTest.setMinutes(request.minutes());
        mockTest.setStatus(request.status() == null ? TestStatus.PUBLISHED : request.status());
        if (request.fireLevel() != null) mockTest.setFireLevel(request.fireLevel());
        else mockTest.setFeatured(Boolean.TRUE.equals(request.featured()));
    }

    private void validateQuestionDataJson(String questionData) {
        if (questionData == null || questionData.trim().isBlank()) return;
        try {
            objectMapper.readTree(questionData);
        } catch (Exception ex) {
            throw new IllegalArgumentException("questionData không phải JSON hợp lệ. Hãy import file CSV đầy đủ, không bị cắt nội dung.");
        }
    }

    private MockTestDtos.MockTestResponse response(MockTest mockTest) {
        return new MockTestDtos.MockTestResponse(mockTest.getId(), mockTest.getExternalId(), mockTest.getSkill(),
                clean(mockTest.getTitle()), clean(mockTest.getDescription()), clean(mockTest.getQuestions()),
                clean(mockTest.getQuestionData()), clean(mockTest.getMinutes()), mockTest.getStatus(),
                mockTest.isFeatured(), mockTest.getFireLevel(), mockTest.getUpdatedAt(), true, null, priority(mockTest));
    }

    private String priority(MockTest test) {
        try {
            var data = objectMapper.readTree(test.getQuestionData() == null ? "[]" : test.getQuestionData());
            for (String key : List.of("full_test_priority", "exam_priority", "priority")) {
                var values = data.findValuesAsText(key);
                for (String value : values) {
                    String normalized = java.text.Normalizer.normalize(clean(value), java.text.Normalizer.Form.NFD)
                            .replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT).replace('đ', 'd').trim();
                    if (normalized.equals("quan trong")) return "IMPORTANT";
                    if (normalized.equals("dang chu y")) return "NOTABLE";
                    if (normalized.equals("tham khao")) return "REFERENCE";
                }
            }
        } catch (Exception ignored) {
            // Older tests can have no question data or no priority metadata.
        }
        return test.isFeatured() ? "IMPORTANT" : "REFERENCE";
    }

    private String csv(CSVRecord record, String name, String fallback) {
        return record.isMapped(name) ? record.get(name).trim() : fallback;
    }

    private String flexibleCsv(CSVRecord record, String name) {
        String target = normalizeFieldKey(name);
        for (String header : record.toMap().keySet()) {
            if (normalizeFieldKey(header).equals(target)) {
                return record.get(header).trim();
            }
        }
        return "";
    }

    private boolean isQuestionRowsCsv(List<CSVRecord> records) {
        if (records.isEmpty()) return false;
        CSVRecord first = records.get(0);
        boolean mockTestCsv = first.isMapped("title") && first.isMapped("questions") && first.isMapped("minutes");
        if (mockTestCsv) return false;
        return first.isMapped("prompt")
                || first.isMapped("question")
                || first.isMapped("content")
                || first.isMapped("template")
                || first.isMapped("part")
                || first.isMapped("audioUrl")
                || first.isMapped("audio_url")
                || first.isMapped("answer")
                || first.isMapped("options");
    }

    private boolean isBlankCsvRecord(CSVRecord record) {
        for (String value : record) {
            if (value != null && !value.trim().isBlank()) return false;
        }
        return true;
    }

    private String required(CSVRecord record, String name) {
        String value = csv(record, name, "");
        if (value.isBlank()) throw new IllegalArgumentException("Missing " + name);
        return value;
    }

    private String parseSkill(String value) {
        String normalized = value.trim().toUpperCase();
        if (normalized.equals("GRAMMAR_VOCABULARY") || normalized.equals("GRAMMAR&VOCABULARY") || normalized.equals("G&V")) {
            return "GRAMMAR";
        }
        if (!List.of("FULL", "SPEAKING", "LISTENING", "GRAMMAR", "READING", "WRITING").contains(normalized)) {
            throw new IllegalArgumentException("Invalid skill: " + value);
        }
        return normalized;
    }

    private String inferSkill(CSVRecord record) {
        String raw = firstNonBlank(csv(record, "skill", ""), csv(record, "section", ""), csv(record, "template", ""), csv(record, "type", ""));
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        if (normalized.contains("SPEAK") || normalized.contains("NOI") || normalized.contains("NÓI")) return "SPEAKING";
        if (normalized.contains("LISTEN") || normalized.contains("NGHE")) return "LISTENING";
        if (normalized.contains("READ") || normalized.contains("DOC") || normalized.contains("ĐỌC")) return "READING";
        if (normalized.contains("WRITE") || normalized.contains("WRIT") || normalized.contains("VIET") || normalized.contains("VIẾT")) return "WRITING";
        if (normalized.contains("GRAMMAR") || normalized.contains("VOCAB") || normalized.contains("NGU PHAP") || normalized.contains("TỪ VỰNG")) return "GRAMMAR";
        if (normalized.contains("FULL")) return "FULL";
        return "FULL";
    }

    private String inferSkill(CSVRecord record, String fallbackSkill) {
        String skill = inferSkill(record);
        if ("FULL".equals(skill) && fallbackSkill != null && !fallbackSkill.isBlank() && !"FULL".equals(fallbackSkill)) {
            return fallbackSkill;
        }
        return skill;
    }

    private String defaultMinutes(String skill) {
        return switch (skill) {
            case "SPEAKING" -> "12";
            case "LISTENING" -> "40";
            case "GRAMMAR" -> "25";
            case "READING" -> "35";
            case "WRITING" -> "50";
            default -> "162";
        };
    }

    private String skillLabel(String skill) {
        return switch (skill) {
            case "SPEAKING" -> "Speaking";
            case "LISTENING" -> "Listening";
            case "GRAMMAR" -> "Grammar & Vocabulary";
            case "READING" -> "Reading";
            case "WRITING" -> "Writing";
            default -> "Full Aptis";
        };
    }

    private String titleFromImportFilename(String originalFilename) {
        String base = filenameBase(originalFilename);
        if (base.isBlank()) return "";
        String skill = skillFromImportFilename(base);
        String number = importNumberFromFilename(base);
        if (!skill.isBlank() && !number.isBlank()) return skillLabel(skill) + " Practice Test " + number;
        if (!skill.isBlank()) return skillLabel(skill) + " Practice Test";
        return "";
    }

    private String externalIdFromImportFilename(String originalFilename, String skill, String questionData) {
        String base = filenameBase(originalFilename);
        if (base.isBlank()) return "";
        return "import-" + slug(skill + "-" + base.replaceAll("(?i)[_-]?import$", "") + "-" + contentHash(questionData));
    }

    private String contentHash(String value) {
        return Integer.toUnsignedString((value == null ? "" : value).hashCode(), 36);
    }

    private String filenameBase(String originalFilename) {
        String value = originalFilename == null ? "" : originalFilename.trim().replace("\\", "/");
        int slash = value.lastIndexOf('/');
        if (slash >= 0) value = value.substring(slash + 1);
        int dot = value.lastIndexOf('.');
        if (dot > 0) value = value.substring(0, dot);
        return value;
    }

    private String skillFromImportFilename(String filenameBase) {
        String normalized = filenameBase.toLowerCase(Locale.ROOT);
        if (normalized.contains("speaking")) return "SPEAKING";
        if (normalized.contains("listening")) return "LISTENING";
        if (normalized.contains("grammar") || normalized.contains("vocabulary")) return "GRAMMAR";
        if (normalized.contains("reading")) return "READING";
        if (normalized.contains("writing")) return "WRITING";
        if (normalized.contains("full")) return "FULL";
        return "";
    }

    private String importNumberFromFilename(String filenameBase) {
        java.util.regex.Matcher matcher = java.util.regex.Pattern
                .compile("(?:^|[_\\s-])(?:de|test|mock)?[_\\s-]*0*(\\d+)(?:[_\\s-]|$)", java.util.regex.Pattern.CASE_INSENSITIVE)
                .matcher(filenameBase);
        return matcher.find() ? matcher.group(1) : "";
    }

    private String templateForSkill(String skill, String part) {
        String normalizedPart = part == null ? "" : part.trim();
        return switch (skill) {
            case "SPEAKING" -> "SPEAKING_PART" + (normalizedPart.isBlank() ? "1" : normalizedPart);
            case "LISTENING" -> "LISTENING_AUDIO_MC";
            case "READING" -> switch (normalizedPart.replaceAll("\\D+", "")) {
                case "2" -> "READING_SENTENCE_ORDER";
                case "3" -> "READING_FORUM_MATCH";
                case "4" -> "READING_HEADING_MATCH";
                default -> "READING_GAP_FILL";
            };
            case "WRITING" -> "WRITING_PART" + (normalizedPart.isBlank() ? "1" : normalizedPart);
            case "GRAMMAR" -> "GRAMMAR_MC";
            default -> "FULL_ROW";
        };
    }

    private String firstNonBlank(String... values) {
        for (String value : values) {
            if (value != null && !value.trim().isBlank()) return value.trim();
        }
        return "";
    }

    private String normalizeFieldKey(String value) {
        return java.text.Normalizer.normalize(value == null ? "" : value, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .replace("đ", "d")
                .replace("Đ", "D")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]", "");
    }

    private String extractUrl(String value) {
        String cleaned = value == null ? "" : value.trim().replaceAll("^[\"']|[\"']$", "");
        java.util.regex.Matcher markdown = java.util.regex.Pattern.compile("\\((https?://[^)\\s]+)\\)", java.util.regex.Pattern.CASE_INSENSITIVE)
                .matcher(cleaned);
        if (markdown.find()) return unescapeMarkdownUrl(markdown.group(1));

        java.util.regex.Matcher raw = java.util.regex.Pattern.compile("https?://\\S+", java.util.regex.Pattern.CASE_INSENSITIVE)
                .matcher(cleaned);
        if (raw.find()) return unescapeMarkdownUrl(raw.group().replaceAll("[),.;]+$", ""));
        return unescapeMarkdownUrl(cleaned);
    }

    private String unescapeMarkdownUrl(String value) {
        return value.replaceAll("\\\\([_*.()\\[\\]`#+\\-=!>])", "$1");
    }

    private String slug(String value) {
        String normalized = value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
        normalized = normalized.replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
        return normalized.isBlank() ? String.valueOf(System.currentTimeMillis()) : normalized;
    }

    private TestStatus parseStatus(String value) {
        String normalized = value.trim().toUpperCase();
        if (normalized.equals("ĐANG HIỆN") || normalized.equals("DANG HIEN")) return TestStatus.PUBLISHED;
        if (normalized.equals("BẢN NHÁP") || normalized.equals("BAN NHAP")) return TestStatus.DRAFT;
        return TestStatus.valueOf(normalized);
    }

    private boolean parseBoolean(String value) {
        String normalized = value == null ? "" : value.trim().toLowerCase();
        return normalized.equals("true") || normalized.equals("1") || normalized.equals("yes")
                || normalized.equals("y") || normalized.equals("featured") || normalized.equals("important")
                || normalized.equals("quan trong") || normalized.equals("quan trọng");
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private String clean(String value) {
        return TextRepair.repair(value);
    }
}
