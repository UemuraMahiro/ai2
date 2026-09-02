package training.taskapp;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

class TaskServiceTest {
    private final TaskService service = new TaskService(new InMemoryTaskRepository());

    @Test
    void trimsTitleAndCreatesOpenTask() {
        Task task = service.create("  設計する  ");

        assertEquals("設計する", task.title());
        assertEquals(false, task.completed());
    }

    @Test
    void rejectsBlankTitle() {
        assertThrows(IllegalArgumentException.class, () -> service.create("   "));
    }

    // TODO Exercise 1: Add a test that rejects a title longer than 100 characters.

    // TODO Exercise 3: Add a test for updating a task ID that does not exist.

    @Test
    void completesExistingTask() {
        Task created = service.create("テストする");

        Task updated = service.updateCompleted(created.id(), true);

        assertEquals(true, updated.completed());
    }
}