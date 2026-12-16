package com.example.aptis.controller;

import com.example.aptis.entity.Prediction;
import com.example.aptis.entity.User;
import com.example.aptis.enums.RoleName;
import com.example.aptis.enums.SkillType;
import com.example.aptis.enums.TestStatus;
import com.example.aptis.repository.PredictionRepository;
import com.example.aptis.repository.RoleRepository;
import com.example.aptis.repository.UserRepository;
import com.example.aptis.security.AppUserDetailsService;
import com.example.aptis.security.JwtService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.http.MediaType;
import org.springframework.transaction.annotation.Transactional;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:startup;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.H2Dialect",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "GOOGLE_CLIENT_ID=", "GOOGLE_CLIENT_SECRET=", "app.mail.enabled=false"
})
@AutoConfigureMockMvc
class StartupHealthTest {
    @Test
    void healthListenerAcceptsContainerTraffic(
            @Autowired org.springframework.boot.web.servlet.context.ServletWebServerApplicationContext context) {
        var server = (org.springframework.boot.web.embedded.tomcat.TomcatWebServer) context.getWebServer();
        var protocol = (org.apache.coyote.AbstractProtocol<?>) server.getTomcat().getConnector().getProtocolHandler();
        org.junit.jupiter.api.Assertions.assertEquals("0.0.0.0", protocol.getAddress().getHostAddress());
        var client = new org.springframework.web.client.RestTemplate();
        for (String path : java.util.List.of("/", "/health")) {
            String url = "http://127.0.0.1:" + server.getPort() + path;
            var response = client.getForEntity(url, java.util.Map.class);
            org.junit.jupiter.api.Assertions.assertEquals(200, response.getStatusCode().value());
            org.junit.jupiter.api.Assertions.assertEquals("UP", response.getBody().get("status"));
            var head = client.exchange(url, org.springframework.http.HttpMethod.HEAD, null, Void.class);
            org.junit.jupiter.api.Assertions.assertEquals(200, head.getStatusCode().value());
        }
    }

    @Autowired MockMvc mvc;
    @Autowired PredictionRepository predictions;
    @Autowired RoleRepository roles;
    @Autowired UserRepository users;
    @Autowired AppUserDetailsService userDetails;
    @Autowired JwtService jwt;
    @Autowired ObjectMapper json;
    @Autowired com.example.aptis.service.CoreService core;

    @Test
    @Transactional
    void onlyAdminCanChangeQuestionFireLevelWithoutReplacingAnswers() throws Exception {
        String admin = authorization(RoleName.ADMIN);
        var q = core.questions(null, false).stream().filter(item -> !item.answers().isEmpty()).findFirst().orElseThrow();
        String path = "/api/questions/" + q.id() + "/fire-level";
        core.setQuestionDraft(q.id(), true);
        mvc.perform(put(path).param("level", "2").header("Authorization", authorization(RoleName.STUDENT)))
                .andExpect(status().isForbidden());
        for (int level : new int[]{1, 2, 3, 0}) {
            mvc.perform(put(path).param("level", String.valueOf(level)).header("Authorization", admin))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.fireLevel").value(level))
                    .andExpect(jsonPath("$.data.featured").value(level > 0))
                    .andExpect(jsonPath("$.data.draft").value(true));
            org.junit.jupiter.api.Assertions.assertEquals(q.answers(), core.question(q.id(), true).answers());
        }
    }

    @Test
    @Transactional
    void adminCanHideAndRestoreQuestion() throws Exception {
        String admin = authorization(RoleName.ADMIN);
        var q = core.questions(null, false).get(0);
        String path = "/api/questions/" + q.id() + "/draft";
        mvc.perform(put(path).param("draft", "true").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.draft").value(true));
        org.junit.jupiter.api.Assertions.assertTrue(core.questions(q.testId(), false).stream()
                .noneMatch(item -> item.id().equals(q.id())));
        org.junit.jupiter.api.Assertions.assertTrue(core.question(q.id(), true).draft());
        mvc.perform(put(path).param("draft", "false").header("Authorization", authorization(RoleName.STUDENT)))
                .andExpect(status().isForbidden());
        mvc.perform(put(path).param("draft", "false").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.draft").value(false));
        org.junit.jupiter.api.Assertions.assertTrue(core.questions(q.testId(), false).contains(q));
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void adminCanSetAndClearPublicFireLevel() throws Exception {
        String token = authorization(RoleName.ADMIN);
        String path = "/api/mock-tests";
        String body = """
                {"skill":"READING","title":"Fire level test","fireLevel":3}
                """;
        var result = mvc.perform(post(path).header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.featured").value(true)).andReturn();
        long id = json.readTree(result.getResponse().getContentAsString()).at("/data/id").asLong();
        mvc.perform(get(path)).andExpect(jsonPath("$.data[?(@.id == " + id + " && @.fireLevel == 3)]").isNotEmpty());
        mvc.perform(put(path + "/" + id).header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON).content(body.replace(":3", ":0")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.featured").value(false))
                .andExpect(jsonPath("$.data.fireLevel").value(0));
        mvc.perform(delete(path + "/" + id).header("Authorization", token)).andExpect(status().isOk());
    }

    @Test
    void startsWithoutGoogleCredentialsAndExposesPublicHealth() throws Exception {
        mvc.perform(get("/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
        mvc.perform(get("/api/users" )).andExpect(status().isUnauthorized());
    }

    @Test
    @Transactional
    void rapidKeysKeepDraftsAndLegacyPredictionsOutOfThePublishedList() throws Exception {
        Prediction legacy = savePrediction("Legacy prediction", null, TestStatus.PUBLISHED);
        Prediction published = savePrediction("Rapid key", true, TestStatus.PUBLISHED);
        Prediction draft = savePrediction("Rapid key draft", true, TestStatus.DRAFT);

        String adminToken = authorization(RoleName.ADMIN);
        String studentToken = authorization(RoleName.STUDENT);

        mvc.perform(get("/api/rapid-keys").header("Authorization", adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].id", hasItem(published.getId().intValue())))
                .andExpect(jsonPath("$.data[*].id", not(hasItem(draft.getId().intValue()))))
                .andExpect(jsonPath("$.data[*].id", not(hasItem(legacy.getId().intValue()))));
        mvc.perform(get("/api/rapid-keys/admin").header("Authorization", adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].id", hasItem(draft.getId().intValue())));
        mvc.perform(get("/api/rapid-keys/admin").header("Authorization", studentToken))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/rapid-keys").header("Authorization", studentToken))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/predictions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].id", hasItem(legacy.getId().intValue())))
                .andExpect(jsonPath("$.data[*].id", not(hasItem(published.getId().intValue()))));
        mvc.perform(delete("/api/predictions/{id}", published.getId()).header("Authorization", adminToken))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/rapid-keys/{id}", legacy.getId()).header("Authorization", adminToken))
                .andExpect(status().isNotFound());
    }

    @Test
    @Transactional
    void rapidLessonCrudAndCsvPreserveStableAnswersAndProgress() throws Exception {
        String admin = authorization(RoleName.ADMIN);
        String student = authorization(RoleName.STUDENT);
        String root = "/api/rapid-keys/lessons";
        var payload = (com.fasterxml.jackson.databind.node.ObjectNode) json.readTree("""
                {"skill":"READING","part":2,"title":"Một bài Reading","status":"PUBLISHED","priority":"HIGH",
                 "displayOrder":0,"complete":true,"document":{"transcript":"Giữ nguyên", "questions":[
                   {"id":"story","kind":"ORDER","text":"Sắp xếp","options":[{"id":"b","text":"Second"},{"id":"a","text":"First"}],
                     "correctIds":["a","b"]}]}}
                """);
        mvc.perform(get(root + "/admin").header("Authorization", student)).andExpect(status().isForbidden());
        var created = mvc.perform(post(root + "/admin").header("Authorization", admin)
                .contentType(MediaType.APPLICATION_JSON).content(payload.toString()))
                .andExpect(status().isOk()).andReturn();
        var row = json.readTree(created.getResponse().getContentAsByteArray()).path("data").path("row");
        long id = row.path("id").asLong();
        mvc.perform(get(root + "/admin").header("Authorization", admin)
                        .param("skill", "READING").param("query", "Second").param("size", "10"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.rows[0].id").value(id))
                .andExpect(jsonPath("$.data.stats.questions").value(1));
        mvc.perform(get(root + "/" + id).header("Authorization", student)).andExpect(status().isForbidden());
        mvc.perform(get(root).header("Authorization", admin).param("skill", "READING")
                        .param("part", "2").param("priority", "HIGH"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.rows[0].id").value(id));
        mvc.perform(get(root).header("Authorization", admin).param("skill", "READING")
                        .param("part", "2").param("priority", "LOW"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.total").value(0));
        mvc.perform(post(root + "/" + id + "/progress").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"questionId\":\"story\",\"answerIds\":[\"b\",\"a\"]}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.correct").value(false));
        mvc.perform(post(root + "/" + id + "/progress").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"questionId\":\"story\",\"answerIds\":[\"a\",\"b\"]}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.correct").value(true));
        var export = mvc.perform(post(root + "/admin/export").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ids\":[" + id + "]}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        var importBody = json.createObjectNode().put("mode", "UPDATE").put("csv", export);
        mvc.perform(post(root + "/admin/import").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content(importBody.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.updated").value(1));
        importBody.put("csv", "id,title\n" + id + ",Tên đã chỉnh sửa\n");
        mvc.perform(post(root + "/admin/import").param("commit", "true").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(importBody.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.success").value(1));
        mvc.perform(get(root + "/" + id).header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.row.title").value("Tên đã chỉnh sửa"))
                .andExpect(jsonPath("$.data.document.transcript").value("Giữ nguyên"))
                .andExpect(jsonPath("$.data.document.questions[0].correctIds[0]").value("a"));
        String bulk = "{\"selection\":{\"ids\":[" + id + "]},\"action\":\"%s\"}";
        mvc.perform(post(root + "/admin/bulk").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content(bulk.formatted("TRASH"))).andExpect(status().isOk());
        mvc.perform(get(root + "/" + id).header("Authorization", admin)).andExpect(status().isNotFound());
        importBody.put("mode", "ADD").put("skill", "READING").put("part", 2)
                .put("csv", "title\nTên đã chỉnh sửa\n");
        mvc.perform(post(root + "/admin/import").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(importBody.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.entries[0].action").value("RESTORED"));
        mvc.perform(get(root + "/" + id).header("Authorization", admin)).andExpect(status().isNotFound());
        mvc.perform(post(root + "/admin/import").param("commit", "true").header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content(importBody.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.entries[0].id").value(id))
                .andExpect(jsonPath("$.data.entries[0].action").value("RESTORED"));
        mvc.perform(get(root + "/" + id + "/progress").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.story").value(true));
    }

    @Test
    @Transactional
    void rapidKeysImportAptisListeningCsvAndSkipTheSameSourceOnRetry() throws Exception {
        String admin = authorization(RoleName.ADMIN);
        String root = "/api/rapid-keys/lessons/admin";
        String csv = """
                type,topic,content,audio_url,script_text,answer1,answer2,answer3,answer4,answer5,answer6,correct_index_person1,correct_index_person2,correct_index_person3,correct_index_person4
                MATCHING_4_PEOPLE,Môi trường,Four people are speaking,/audio/listening.mp3,"Transcript
                tiếng Việt",One,Two,Three,Four,Five,Six,1,2,3,4
                MATCHING_4_PEOPLE,Lỗi,Missing fields
                """;
        var body = json.createObjectNode().put("mode", "ADD").put("skill", "LISTENING").put("part", 2).put("csv", csv);
        mvc.perform(post(root + "/import").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content(body.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.added").value(1))
                .andExpect(jsonPath("$.data.failed").value(1)).andExpect(jsonPath("$.data.entries[1].row").value(4));
        mvc.perform(get(root).header("Authorization", admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(0));
        mvc.perform(post(root + "/import").header("Authorization", admin).param("commit", "true")
                        .contentType(MediaType.APPLICATION_JSON).content(body.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.added").value(1));
        body.put("mode", "SKIP");
        mvc.perform(post(root + "/import").header("Authorization", admin).param("commit", "true")
                        .contentType(MediaType.APPLICATION_JSON).content(body.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.skipped").value(1));
        var listed = mvc.perform(get(root).header("Authorization", admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.rows[0].questionCount").value(4))
                .andExpect(jsonPath("$.data.total").value(1)).andReturn();
        long id = json.readTree(listed.getResponse().getContentAsByteArray()).path("data").path("rows").get(0).path("id").asLong();
        mvc.perform(post(root + "/bulk").header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"selection\":{\"ids\":[" + id + "]},\"action\":\"STATUS\",\"value\":\"PUBLISHED\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data").value(1));
        mvc.perform(get(root + "/" + id).header("Authorization", admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.document.audioUrl").value("/audio/listening.mp3"))
                .andExpect(jsonPath("$.data.document.questions[0].options.length()").value(6));
    }

    @Test
    @Transactional
    void importOrderingSetsAndGradeLongKeys() throws Exception {
        String admin = authorization(RoleName.ADMIN);
        String root = "/api/rapid-keys/lessons";
        String file = System.getProperty("orderingCsv");
        String document = """
                {"questions":[{"id":"story","kind":"ORDER","text":"Order","options":[{"id":"a","text":"First"},
                {"id":"b","text":"Second"}],"correctIds":["a","b"]}]}
                """.strip();
        String csv = file == null ? "skill,part,title,key_en,document_json\nREADING,3,Traffic Light Problems,a → b → c → d → e → f,\""
                + document.replace("\"", "\"\"") + "\"" : java.nio.file.Files.readString(java.nio.file.Path.of(file));
        int count = file == null ? 1 : 16;
        var body = json.createObjectNode().put("csv", csv).put("mode", "SKIP").put("part", 2).put("skill", "READING");
        for (boolean commit : new boolean[]{false, true, true}) {
            var response = mvc.perform(post(root + "/admin/import").param("commit", String.valueOf(commit))
                    .header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content(body.toString()))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.failed").value(0))
                    .andExpect(jsonPath("$.data.orderingRows").value(count)).andReturn();
            var data = json.readTree(response.getResponse().getContentAsByteArray()).path("data");
            org.junit.jupiter.api.Assertions.assertEquals(count, data.path("added").asInt() + data.path("skipped").asInt());
        }
        var list = mvc.perform(get(root + "/admin").header("Authorization", admin).param("part","2")
                .param("skill","READING").param("status","DRAFT").param("query","Traffic Light Problems"))
                .andExpect(jsonPath("$.data.total").value(1)).andReturn();
        long id = json.readTree(list.getResponse().getContentAsByteArray()).at("/data/rows/0/id").asLong();
        for (String change : new String[]{"PRIORITY:HIGH", "STATUS:PUBLISHED"}) {
            String[] fields = change.split(":");
            var command = json.createObjectNode().put("action", fields[0]).put("value",fields[1]).put("expectedCount",1);
            command.putObject("selection").putArray("ids").add(id);
            mvc.perform(post(root + "/admin/bulk").header("Authorization",admin).contentType(MediaType.APPLICATION_JSON)
                    .content(command.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.data").value(1));
        }
        for (boolean correct : new boolean[]{false,true}) {
            var answer = json.createObjectNode().put("questionId","story").put("keyOrder",true);
            answer.putArray("answerIds").add(correct ? "0":"1").add(correct ? "1":"0").add("2").add("3").add("4").add("5");
            mvc.perform(post(root + "/" + id + "/progress").header("Authorization",admin)
                    .contentType(MediaType.APPLICATION_JSON).content(answer.toString()))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.correct").value(correct));
        }
    }

    @Test
    @Transactional
    void listeningTipsArePublicAndOnlyAdminsCanPublish() throws Exception {
        String path = "/api/lessons/listening-q15";
        String body = """
                {"topics":[{"topic":"Politics","subtitle":"Chính trị","variants":[
                {"speaker":"Nam","key":"B - M - W - B","note":"Mẹo nhớ"}]}]}
                """;
        String admin = authorization(RoleName.ADMIN);
        mvc.perform(get(path)).andExpect(status().isOk()).andExpect(jsonPath("$.data.topics").isEmpty());
        mvc.perform(get(path).header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.topics").isEmpty());
        mvc.perform(put(path).header("Authorization", authorization(RoleName.STUDENT))
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        mvc.perform(put(path).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content(body.replace("B - M - W - B", "ABC"))).andExpect(status().isBadRequest());
        mvc.perform(put(path).header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                .content(body)).andExpect(status().isOk());
        mvc.perform(get(path)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.topics[0].variants[0].note").value("Mẹo nhớ"));
    }

    private String authorization(RoleName role) {
        User user = new User();
        user.setEmail("rapid-key-" + role.name() + "@example.test");
        user.setFullName(role.name());
        user.setPassword("unused");
        user.setActiveSessionId("rapid-key-session");
        user.getRoles().add(roles.findByName(role).orElseThrow());
        users.save(user);
        return "Bearer " + jwt.generate(userDetails.loadUserByUsername(user.getEmail()), user.getActiveSessionId());
    }

    private Prediction savePrediction(String title, Boolean rapidKey, TestStatus status) {
        Prediction item = new Prediction();
        item.setTitle(title);
        item.setContent(title);
        item.setSkill(SkillType.READING);
        item.setRapidKey(rapidKey);
        item.setStatus(status);
        return predictions.save(item);
    }
}
