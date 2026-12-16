package com.example.aptis.service;

import com.example.aptis.entity.Question;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import static org.junit.jupiter.api.Assertions.*;

class FireLevelTest {
    @Test
    void legacyFlagsAndExplicitLevelsStayConsistent() {
        Question q = new Question();
        ReflectionTestUtils.setField(q, "featured", true);
        assertEquals(1, q.getFireLevel());
        for (int level = 3; level >= 0; level--) {
            q.setFireLevel(level);
            assertEquals(level, q.getFireLevel());
            assertEquals(level > 0, q.isFeatured());
        }
        assertThrows(IllegalArgumentException.class, () -> q.setFireLevel(4));
        assertThrows(IllegalArgumentException.class, () -> q.setFireLevel(-1));
    }
}
