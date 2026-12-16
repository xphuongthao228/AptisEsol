package com.example.aptis.rapid;

import com.example.aptis.dto.ApiResponse;
import com.example.aptis.enums.SkillType;
import com.example.aptis.enums.TestMode;
import com.example.aptis.repository.QuestionRepository;
import com.example.aptis.repository.TestRepository;
import com.example.aptis.service.PaymentService;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.data.domain.PageRequest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.util.List;
import java.util.Locale;
import static com.example.aptis.rapid.RapidDtos.*;

@RestController
@RequestMapping("/api/rapid-keys/lessons")
@RequiredArgsConstructor
public class RapidLessonController {
    private final RapidLessonService service;
    private final RapidCsvService csv;
    private final PaymentService payments;
    private final QuestionRepository questions;
    private final TestRepository tests;
    private final RapidQuestionFormat format;

    @ExceptionHandler({OptimisticLockingFailureException.class, DataIntegrityViolationException.class})
    public ResponseEntity<ApiResponse<Void>> concurrentChange() {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(ApiResponse.error("Dữ liệu đã thay đổi hoặc bị trùng. Vui lòng tải lại và thử lại.", null));
    }

    @GetMapping("/admin")
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<Listing> list(@ModelAttribute Filters filters, @RequestParam(defaultValue = "0") int page,
                                     @RequestParam(defaultValue = "20") int size) {
        return ApiResponse.ok(service.list(filters, page, size));
    }

    @GetMapping("/admin/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<Lesson> detail(@PathVariable long id) {
        return ApiResponse.ok(service.detail(id));
    }

    @PostMapping("/admin")
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<Lesson> create(@Valid @RequestBody Save body) {
        return ApiResponse.ok(service.save(null, body));
    }

    @PutMapping("/admin/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<Lesson> update(@PathVariable long id, @Valid @RequestBody Save body) {
        return ApiResponse.ok(service.save(id, body));
    }

    @PostMapping("/admin/bulk")
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<Integer> bulk(@Valid @RequestBody Bulk body) {
        return ApiResponse.ok(service.bulk(body));
    }

    @GetMapping("/admin/source/{testId}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public ApiResponse<List<ObjectNode>> source(@PathVariable long testId, @RequestParam String skill, @RequestParam int part) {
        RapidLessonService.require(part >= 1 && part <= 4 && List.of("READING", "LISTENING").contains(skill), "Part không hợp lệ");
        return ApiResponse.ok(questions.findByTestIdAndDeletedAtIsNullOrderBySortOrderAsc(testId).stream()
                .filter(q -> q.getTest().getDeletedAt() == null && q.getTest().getSkill().getType().name().equals(skill)
                        && q.getTest().getMode() != TestMode.EXAM)
                .map(q -> {
                    var item = format.original(q);
                    try { item.set("document", format.fromBank(q, part)); }
                    catch (IllegalArgumentException ex) { item.put("error", ex.getMessage()); }
                    return item;
                }).toList());
    }

    @GetMapping("/admin/source")
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<List<TestRepository.RapidSourceTest>> searchSource(@RequestParam SkillType skill,
            @RequestParam(defaultValue = "") String query) {
        RapidLessonService.require(skill == SkillType.READING || skill == SkillType.LISTENING, "Kỹ năng không hợp lệ");
        String term = query.strip().toLowerCase(Locale.ROOT);
        String pattern = "%" + term.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
        Long id = null;
        try { id = Long.parseLong(term); }
        catch (NumberFormatException ignored) { /* Search by title. */ }
        return ApiResponse.ok(tests.searchRapidSources(skill, pattern, id, PageRequest.of(0, 30)));
    }

    @PostMapping("/admin/import")
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<RapidCsvService.Report> importRows(@Valid @RequestBody RapidCsvService.ImportRequest request,
                                                         @RequestParam(defaultValue = "false") boolean commit) {
        try { return ApiResponse.ok(csv.importRows(request, commit)); }
        catch (IOException | java.io.UncheckedIOException ex) { throw new IllegalArgumentException("CSV sai định dạng", ex); }
    }

    @PostMapping("/admin/export")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<String> exportRows(@RequestBody Selection request) throws IOException {
        return ResponseEntity.ok().contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=aptis-hoc-key.csv")
                .body(csv.exportRows(request));
    }

    @GetMapping
    public ApiResponse<Listing> published(Authentication auth, @RequestParam(required = false) String skill,
                                           @RequestParam(required = false) Integer part,
                                           @RequestParam(required = false) String priority,
                                           @RequestParam(defaultValue = "0") int page) {
        checkAccess(auth);
        RapidLessonService.require(priority == null || List.of("HIGH", "MEDIUM", "LOW", "NONE").contains(priority), "Mức ưu tiên không hợp lệ");
        return ApiResponse.ok(service.list(new Filters(skill, part, "PUBLISHED", priority, null, null, null, null, false), page, 20));
    }

    @GetMapping("/{id}")
    public ApiResponse<Lesson> lesson(Authentication auth, @PathVariable long id) {
        checkAccess(auth);
        return ApiResponse.ok(service.forLearner(id));
    }

    @GetMapping("/{id}/progress")
    public ApiResponse<ObjectNode> progress(Authentication auth, @PathVariable long id) {
        checkAccess(auth);
        return ApiResponse.ok(service.progress(id, auth.getName()));
    }

    @PostMapping("/{id}/progress")
    public ApiResponse<ObjectNode> submit(Authentication auth, @PathVariable long id, @Valid @RequestBody Progress body) {
        checkAccess(auth);
        return ApiResponse.ok(service.submit(id, auth.getName(), body));
    }

    private void checkAccess(Authentication auth) {
        if (auth == null || (auth.getAuthorities().stream().noneMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()))
                && !payments.hasProAccess(auth.getName()))) {
            throw new AccessDeniedException("Học Key cấp tốc yêu cầu tài khoản Pro còn hạn");
        }
    }
}
