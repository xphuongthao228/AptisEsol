package com.example.aptis.service;

import com.example.aptis.dto.CoreDtos;
import com.example.aptis.entity.Lesson;
import com.example.aptis.enums.*;
import com.example.aptis.mapper.DtoMapper;
import com.example.aptis.repository.LessonRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class VideoPositionTest {
    @Mock LessonRepository lessons;
    @Mock DtoMapper mapper;
    @InjectMocks CoreService service;

    private Lesson video(long id) {
        Lesson lesson = new Lesson();
        lesson.setId(id);
        lesson.setResourceType(LessonResourceType.VIDEO);
        return lesson;
    }

    @Test
    void insertBetweenExistingVideosAndMoveToFirst() {
        Lesson first = video(1), last = video(2), draft = video(3);
        draft.setStatus(TestStatus.DRAFT);
        when(lessons.findByDeletedAtIsNullOrderByUpdatedAtDesc()).thenReturn(List.of(first, draft, last));
        when(lessons.save(any(Lesson.class))).thenAnswer(call -> call.getArgument(0));
        service.saveLesson(new CoreDtos.LessonRequest(SkillType.READING, "New", null, null,
                TestStatus.PUBLISHED, LessonResourceType.VIDEO, "https://example.org/a.mp4", null), 2);
        var saved = ArgumentCaptor.forClass(Lesson.class);
        verify(lessons).save(saved.capture());
        Lesson middle = saved.getValue();
        middle.setId(4L);
        assertEquals(2, middle.getVideoPosition());
        assertEquals(3, last.getVideoPosition());
        assertNull(draft.getVideoPosition());
        when(lessons.findByDeletedAtIsNullOrderByUpdatedAtDesc()).thenReturn(List.of(middle, last, first, draft));
        when(lessons.findById(2L)).thenReturn(Optional.of(last));
        service.moveVideo(2L, 1);
        assertEquals(1, last.getVideoPosition());
        assertEquals(2, first.getVideoPosition());
        assertEquals(3, middle.getVideoPosition());
        assertThrows(IllegalArgumentException.class, () -> service.moveVideo(2L, 4));
        assertEquals(1, last.getVideoPosition());
    }
}
