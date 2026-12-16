package com.example.aptis.rapid;

import com.example.aptis.entity.Question;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.*;
import static com.example.aptis.rapid.RapidLessonService.require;

@Component
@RequiredArgsConstructor
public class RapidQuestionFormat {
    private final ObjectMapper json;

    public ObjectNode original(Question q) {
        ObjectNode item = json.createObjectNode().put("id", q.getId()).put("testId", q.getTest().getId())
                .put("type", q.getType().name()).put("topic", q.getTopic()).put("content", q.getContent())
                .put("audioUrl", q.getAudioUrl()).put("transcript", q.getScriptText()).put("explanation", q.getExplanation())
                .put("points", q.getPoints()).put("sortOrder", q.getSortOrder()).put("featured", q.isFeatured()).put("fireLevel", q.getFireLevel());
        ArrayNode answers = item.putArray("answers");
        q.getAnswers().stream().filter(a -> a.getDeletedAt() == null).forEach(a -> answers.addObject().put("id", a.getId())
                .put("text", a.getContent()).put("correct", a.isCorrect()).put("sortOrder", a.getSortOrder()));
        return item;
    }

    public ObjectNode fromBank(Question question, int part) {
        ObjectNode source = original(question);
        ObjectNode doc = fromContent(source.path("content").asText(), source.path("answers"), "bank-" + question.getId(),
                question.getTest().getSkill().getType().name(), part);
        copyFields(source, doc);
        doc.path("questions").forEach(item -> ((ObjectNode) item).put("sourceId", question.getId()));
        return doc;
    }

    public ObjectNode fromCsv(Map<String, String> row, String skill, int part, String prefix) {
        String content = get(row, "content");
        String rawAnswers = get(row, "answers_json");
        ArrayNode answers = json.createArrayNode();
        if (!rawAnswers.isBlank()) {
            try {
                require(json.readTree(rawAnswers) instanceof ArrayNode, "answers_json phải là mảng");
                for (JsonNode a : json.readTree(rawAnswers)) {
                    String label = a.path("content").asText(a.path("text").asText());
                    answers.addObject().put("id", a.path("id").asText(Integer.toString(answers.size() + 1)))
                            .put("text", label).put("correct", a.path("correct").asBoolean());
                }
            } catch (Exception ex) { throw new IllegalArgumentException("answers_json: " + ex.getMessage()); }
        } else {
            String raw = first(row, "correct_indices", "correct_index");
            Set<String> indexes = new HashSet<>(Arrays.asList(raw.split("[|,; ]+")));
            Set<String> populated = new HashSet<>();
            for (int i = 1; i <= 100; i++) {
                String text = get(row, "answer" + i);
                if (!text.isBlank()) {
                    populated.add(Integer.toString(i));
                    answers.addObject().put("id", i).put("text", text).put("correct", indexes.contains(Integer.toString(i)));
                }
            }
            require(raw.isBlank() || populated.containsAll(indexes), "correct_index/correct_indices không khớp lựa chọn");
        }
        JsonNode parsed = content.startsWith("{") ? template(content) : null;
        if (parsed == null && "LISTENING".equals(skill)) {
            if (part == 2 || part == 3) {
                ObjectNode data = json.createObjectNode().put("template", part == 2
                        ? "LISTENING_PEOPLE_MATCH" : "LISTENING_OPINION_MATCH").put("instructions", content);
                ArrayNode options = data.putArray("options");
                if (answers.isEmpty() && part == 3) { options.add("Man").add("Woman").add("Both"); }
                else answers.forEach(a -> options.add(a.path("text").asText()));
                ArrayNode rows = data.putArray("rows");
                ArrayNode correct = data.putArray("correctAnswers");
                String combined = first(row, "statements", "rows");
                String[] statements = combined.isBlank() ? new String[0] : combined.split("\\|", -1);
                for (int i = 1; i <= 4; i++) {
                    String statement = part == 2 ? "Person " + i : first(row, "statement" + i, "question" + i);
                    if (statement.isBlank() && statements.length >= i) statement = statements[i - 1];
                    require(!statement.isBlank(), "statement" + i + " bị thiếu");
                    rows.add(statement);
                    String index = get(row, "correct_index_" + (part == 2 ? "person" : "statement") + i);
                    correct.add(index.isBlank() ? first(row, "correct_statement" + i, "correct_answer" + i) : at(options, index));
                }
                content = data.toString();
            } else if (!first(row, "question1", "q1", "prompt1", "q1_answer1").isBlank()) {
                ObjectNode data = json.createObjectNode().put("template", "LISTENING_AUDIO_MC");
                ArrayNode groups = data.putArray("groups");
                for (int i = 1; i <= 2; i++) {
                    String prompt = first(row, "question" + i, "q" + i, "prompt" + i);
                    if (i == 1 && prompt.isBlank()) prompt = content;
                    if (prompt.isBlank()) continue;
                    ObjectNode group = groups.addObject().put("prompt", prompt);
                    ArrayNode options = group.putArray("options");
                    for (int j = 1; j <= 6; j++) {
                        String label = first(row, "q" + i + "_answer" + j, "question" + i + "_answer" + j);
                        if (!label.isBlank()) options.add(label);
                    }
                    String index = first(row, "q" + i + "_correct_index", "correct_index_question" + i);
                    group.put("correctAnswer", index.isBlank() ? first(row, "correct_answer" + i, "q" + i + "_correct_answer") : at(options, index));
                }
                content = data.toString();
            }
        }
        ObjectNode doc = fromContent(content, answers, prefix, skill, part);
        for (String[] fields : List.of(new String[]{"audioUrl", "audio_url", "audiourl", "audio"},
                new String[]{"transcript", "script_text", "scripttext", "transcript"},
                new String[]{"transcriptTranslation", "transcript_translation"}, new String[]{"explanation", "explanation"},
                new String[]{"translation", "translation"}, new String[]{"imageUrl", "image_url", "imageurl", "image"})) {
            String value = first(row, Arrays.copyOfRange(fields, 1, fields.length));
            if (!value.isBlank()) doc.put(fields[0], value);
        }
        ObjectNode raw = doc.putObject("originalCsv");
        row.forEach(raw::put);
        return doc;
    }

    private String at(ArrayNode values, String index) {
        try {
            int position = Integer.parseInt(index) - 1;
            require(position >= 0 && position < values.size(), "Chỉ số đáp án ngoài phạm vi: " + index);
            return values.get(position).asText();
        } catch (NumberFormatException ex) { throw new IllegalArgumentException("Chỉ số đáp án không hợp lệ: " + index); }
    }

    private void copyFields(JsonNode source, ObjectNode target) {
        for (String field : List.of("audioUrl", "imageUrl", "transcript", "transcriptTranslation", "explanation", "translation", "summary")) {
            if (source.path(field).isTextual() && !source.path(field).asText().isBlank()) target.set(field, source.path(field));
        }
        if (!target.has("transcript") && source.path("scriptText").isTextual()) target.set("transcript", source.path("scriptText"));
    }

    ObjectNode fromContent(String content, JsonNode answers, String prefix, String skill, int part) {
        ObjectNode doc = json.createObjectNode();
        ArrayNode result = doc.putArray("questions");
        JsonNode data = template(content);
        String type = data == null ? "" : data.path("template").asText();
        if (type.isBlank()) {
            String prompt = data == null ? content : pick(data, "text", "prompt", "question", "content").asText(content);
            ObjectNode q = prompt(result, prefix, prompt);
            for (JsonNode a : answers) {
                String id = prefix + "-a-" + a.path("id").asText();
                q.withArray("options").addObject().put("id", id).put("text", a.path("text").asText());
                if (a.path("correct").asBoolean()) q.withArray("correctIds").add(id);
            }
            if (data != null) copyFields(data, doc);
            return doc;
        }
        require(type.startsWith(skill + "_"), "Template không thuộc kỹ năng " + skill);
        if (data.has("part")) require(data.path("part").asInt() == part, "Template không thuộc Part " + part);
        String expected = switch (type) {
            case "READING_GAP_FILL" -> "READING1";
            case "READING_SENTENCE_ORDER" -> "READING2";
            case "READING_FORUM_MATCH" -> "READING3";
            case "READING_HEADING_MATCH" -> "READING4";
            case "LISTENING_PEOPLE_MATCH" -> "LISTENING2";
            case "LISTENING_OPINION_MATCH" -> "LISTENING3";
            default -> skill + part;
        };
        require(expected.equals(skill + part), "Template không thuộc Part " + part);
        copyFields(data, doc);
        if (data.path("instructions").isTextual()) doc.set("instructions", data.path("instructions"));
        JsonNode templateText = pick(data, "text", "passage", "message", "story", "body");
        if (templateText.isTextual()) doc.put("instructions", templateText.asText());
        if ("READING_GAP_FILL".equals(type)) {
            String intro = data.path("before").asText("");
            String ending = data.path("after").asText("");
            if (!intro.isBlank() || !ending.isBlank())
                doc.put("instructions", String.join("\n\n", doc.path("instructions").asText(""), intro, ending).strip());
        }
        JsonNode labels = pick(data, "options", "headings", "choices");
        JsonNode correct = pick(data, "correctAnswers", "answers");
        switch (type) {
            case "READING_SENTENCE_ORDER" -> {
                JsonNode order = pick(data, "correctSentences", "correctOrder", "sentences");
                JsonNode sentences = pick(data, "displaySentences", "sentences", "correctSentences", "correctOrder");
                ObjectNode q = prompt(result, prefix, "Sắp xếp các câu theo đúng thứ tự").put("kind", "ORDER");
                choices(q, sentences);
                Set<String> used = new HashSet<>();
                for (JsonNode sentence : order) {
                    String answer = answerId(q, sentence.asText(), used);
                    if (answer != null) { used.add(answer); q.withArray("correctIds").add(answer); }
                }
            }
            case "LISTENING_AUDIO_MC" -> {
                int i = 0;
                for (JsonNode item : data.path("groups")) {
                    ObjectNode q = prompt(result, prefix + "-" + ++i, item.path("prompt").asText());
                    choices(q, item.path("options"));
                    correct(q, item.path("correctAnswer").asText());
                }
            }
            case "LISTENING_PEOPLE_MATCH", "LISTENING_OPINION_MATCH", "READING_HEADING_MATCH", "READING_FORUM_MATCH", "READING_GAP_FILL" -> {
                JsonNode rows = pick(data, "statements", "paragraphs", "rows", "questions", "gaps");
                if ("READING_FORUM_MATCH".equals(type)) {
                    JsonNode people = pick(data, "opinions", "people", "posts", "speakers", "profiles", "texts", "peopleTexts");
                    ArrayNode names = json.createArrayNode();
                    ObjectNode groups = doc.putObject("groups");
                    for (int i = 0; i < 4; i++) {
                        String name = String.valueOf((char) ('A' + i));
                        names.add(name);
                        JsonNode person = people.isObject() ? people.path(name) : people.path(i);
                        groups.putObject(name).put("text", label(person)).put("title", person.path("name").asText());
                    }
                    if (!labels.isArray() || labels.isEmpty()) labels = names;
                }
                int total = Math.max(rows.size(), correct.size());
                for (int i = 0; i < total; i++) {
                    JsonNode row = rows.path(i);
                    String text = label(row);
                    if (text.isBlank()) text = "READING_GAP_FILL".equals(type) ? "Chỗ trống " + (i + 1) : "Mục " + (i + 1);
                    ObjectNode q = prompt(result, prefix + "-" + (i + 1), text);
                    JsonNode localOptions = pick(row, "answerOptions", "options", "choices");
                    JsonNode available = localOptions.isArray() ? localOptions : labels;
                    if (available.path(i).isArray()) available = available.path(i);
                    choices(q, available);
                    String answer = label(correct.path(i));
                    if (answer.isBlank()) answer = label(pick(row, "correctAnswer", "answer", "correct"));
                    if (answer.isBlank() && "READING_HEADING_MATCH".equals(type) && !data.has("correctAnswers"))
                        answer = label(labels.path(i));
                    if (q.withArray("options").isEmpty() && !answer.isBlank()) choices(q, json.createArrayNode().add(answer));
                    correct(q, answer);
                }
            }
            default -> {
                ObjectNode q = prompt(result, prefix, pick(data, "prompt", "question", "instructions", "content").asText(content));
                choices(q, labels);
                correct(q, data.path("correctAnswer").asText());
            }
        }
        require(!result.isEmpty(), "Không nhận diện được câu hỏi trong content JSON");
        return doc;
    }

    private JsonNode template(String text) {
        if (!text.stripLeading().startsWith("{")) return null;
        try { return json.readTree(text); }
        catch (Exception ex) { throw new IllegalArgumentException("content chứa JSON không hợp lệ"); }
    }

    private JsonNode pick(JsonNode node, String... keys) {
        for (String key : keys) if (node.hasNonNull(key) && !node.path(key).asText().equals("null")) return node.path(key);
        return json.missingNode();
    }

    private String label(JsonNode value) {
        if (value.isTextual() || value.isNumber()) return value.asText();
        if (value.has("questionStart") || value.has("questionEnd") || value.has("start") || value.has("end")
                || value.has("before") || value.has("after"))
            return pick(value, "questionStart", "start", "before").asText() + " _____ "
                    + pick(value, "questionEnd", "end", "after").asText();
        return pick(value, "text", "content", "prompt", "statement", "paragraph", "label", "title", "description", "name").asText("");
    }

    private ObjectNode prompt(ArrayNode prompts, String id, String text) {
        ObjectNode q = prompts.addObject().put("id", id).put("text", text).put("kind", "CHOICE");
        q.putArray("options");
        q.putArray("correctIds");
        return q;
    }

    private void choices(ObjectNode q, JsonNode labels) {
        Map<String, Integer> occurrences = new HashMap<>();
        labels.forEach(option -> {
            String text = label(option);
            if (!text.isBlank()) {
                String key = UUID.nameUUIDFromBytes(text.getBytes(StandardCharsets.UTF_8)).toString();
                int occurrence = occurrences.merge(key, 1, Integer::sum);
                q.withArray("options").addObject().put("id", key + "-" + occurrence).put("text", text);
            }
        });
    }

    private void correct(ObjectNode q, String value) {
        String id = answerId(q, value, Set.of());
        if (id != null) q.withArray("correctIds").add(id);
    }

    private String answerId(ObjectNode q, String value, Set<String> ignored) {
        if (value.isBlank()) return null;
        for (JsonNode option : q.path("options")) {
            String id = option.path("id").asText();
            if (option.path("text").asText().strip().equalsIgnoreCase(value.strip()) && !ignored.contains(id)) return id;
        }
        return null;
    }

    private String get(Map<String, String> row, String key) { return row.getOrDefault(key, ""); }

    private String first(Map<String, String> row, String... keys) {
        for (String key : keys) if (!get(row, key).isBlank()) return get(row, key);
        return "";
    }
}
