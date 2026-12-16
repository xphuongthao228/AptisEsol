package com.example.aptis.dto;

import com.example.aptis.enums.AiScoringUsageType;
import com.example.aptis.enums.MediaType;
import com.example.aptis.enums.LessonResourceType;
import com.example.aptis.enums.NotificationAudience;
import com.example.aptis.enums.NotificationLevel;
import com.example.aptis.enums.QuestionType;
import com.example.aptis.enums.SkillType;
import com.example.aptis.enums.TestMode;
import com.example.aptis.enums.TestStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public class CoreDtos {
    public record LeaderboardBonusRequest(@NotNull @Positive Integer points,
            @jakarta.validation.constraints.Size(max = 500) String reason) {}

    public record SourcePrompt(String skill, String title, String content) {}
    public record UserUpdateRequest(@NotBlank String fullName, Boolean enabled) {
    }

    public record ExtendUserAccessRequest(@NotNull @Positive Integer days) {
    }

    public record AiScoringUsageResponse(Long id, Long userId, String fullName, String email,
            AiScoringUsageType usageType, LocalDate usageDate, Integer usageCount, LocalDateTime updatedAt) {
    }

    public record SkillRequest(@NotNull SkillType type, @NotBlank String name, String description) {
    }

    public record SkillResponse(Long id, SkillType type, String name, String description) {
    }

    public record TestRequest(@NotNull Long skillId, @NotBlank String title, String description,
            Integer durationMinutes, TestStatus status, TestMode mode, Boolean featured, Integer fireLevel) {
    }

    public record TestResponse(Long id, Long skillId, String skillName, String title, String description,
            Integer durationMinutes, TestStatus status, TestMode mode, Boolean featured, Integer fireLevel, int questionCount) {
    }

    public record LessonRequest(@NotNull SkillType skill, @NotBlank String title, String summary,
            String content, TestStatus status, LessonResourceType resourceType, String resourceUrl, String partLabel) {
    }

    public record LessonResponse(Long id, SkillType skill, String title, String summary, String content,
            TestStatus status, LocalDateTime updatedAt, LessonResourceType resourceType, String resourceUrl,
            String partLabel) {
    }

    public record PredictionRequest(@NotNull SkillType skill, @NotBlank String title, String summary,
            @NotBlank String content, String tags, Integer priority, TestStatus status) {
    }

    public record PredictionResponse(Long id, SkillType skill, String title, String summary, String content,
            String tags, Integer priority, TestStatus status, LocalDateTime updatedAt) {
    }

    public record AnswerRequest(String content, boolean correct, Integer sortOrder) {
    }

    public record AnswerResponse(Long id, String content, boolean correct, Integer sortOrder) {
    }

    public record QuestionRequest(@NotNull Long testId, QuestionType type, @NotBlank String content,
            String topic, String audioUrl, String scriptText, String explanation, Integer points, Integer sortOrder,
            Boolean featured, Integer fireLevel, Boolean draft, List<AnswerRequest> answers) {
    }

    public record QuestionResponse(Long id, Long testId, QuestionType type, String content, String topic,
            String audioUrl, String scriptText, String explanation,
            Integer points, Integer sortOrder, Boolean featured, Integer fireLevel, boolean draft, List<AnswerResponse> answers) {
    }

    public record QuestionImportResponse(List<QuestionResponse> questions, List<TestResponse> tests) {
    }

    public record SubmitAnswerRequest(@NotNull Long questionId, Long answerId, String textAnswer) {
    }

    public record SubmissionRequest(@NotNull Long testId, List<SubmitAnswerRequest> answers) {
    }

    public record PracticeScoreRequest(@NotNull Long questionId, Long answerId, String textAnswer, Boolean correct) {
    }

    public record SubmissionAnswerResponse(Long id, Long questionId, Integer questionNumber, String questionContent,
            String topic, String selectedAnswer, String textAnswer, String correctAnswer, Boolean correct,
            Integer score, String explanation) {
    }

    public record SubmissionResponse(Long id, Long testId, String testTitle, String skillName, Integer totalScore,
            Integer maxScore, LocalDateTime createdAt, List<SubmissionAnswerResponse> answers) {
    }

    public record LeaderboardRowResponse(Integer rank, Long userId, String fullName,
            Long score, Long correctAnswers, Long submissions, LocalDateTime latestSubmissionAt) {
    }

    public record LeaderboardSettingsRequest(LocalDate examDate, LocalDateTime examAt) {
    }

    public record LeaderboardSettingsResponse(LocalDate examDate, LocalDateTime examAt) {
    }

    public record UiSettingsRequest(String studentTheme, String studentSkin) {
    }

    public record UiSettingsResponse(String studentTheme, String studentSkin) {
    }

    public record ProgressResponse(Long skillId, String skillName, Integer completedTests, Integer bestScore) {
    }

    public record MediaResponse(Long id, String originalName, String contentType, Long sizeBytes, MediaType type,
                                boolean banner, boolean bannerActive, Integer bannerSortOrder, String sourceUrl, String bannerTargetUrl) {
    }

    public record MediaBannerRequest(boolean banner, boolean active, @NotNull @PositiveOrZero Integer sortOrder,
                                     @jakarta.validation.constraints.Size(max = 2000) String bannerTargetUrl) {
    }

    public record MediaUrlRequest(@NotBlank String url, @NotNull @PositiveOrZero Integer sortOrder) {
    }

    public record StatisticsResponse(long users, long tests, long submissions, double averageScore) {
    }

    public record NotificationRequest(@NotBlank String title, @NotBlank String message,
            NotificationAudience audience, NotificationLevel level, Boolean active, Boolean pinned) {
    }

    public record NotificationResponse(Long id, String title, String message,
            NotificationAudience audience, NotificationLevel level, Boolean active,
            Boolean pinned, LocalDateTime createdAt, LocalDateTime updatedAt) {
    }
}
