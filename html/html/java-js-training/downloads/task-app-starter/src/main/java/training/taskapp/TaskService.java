package training.taskapp;

import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class TaskService {
    private final TaskRepository repository;

    public TaskService(TaskRepository repository) {
        this.repository = repository;
    }

    public List<Task> findAll() {
        return repository.findAll();
    }

    public Task create(String title) {
        String normalizedTitle = normalizeTitle(title);
        return repository.save(new Task(repository.nextId(), normalizedTitle, false));
    }

    public Task updateCompleted(long id, boolean completed) {
        Task task = repository.findById(id).orElseThrow(() -> new TaskNotFoundException(id));
        return repository.save(task.complete(completed));
    }

    static String normalizeTitle(String title) {
        if (title == null || title.isBlank()) {
            throw new IllegalArgumentException("title is required");
        }
        // TODO Exercise 1: Reject titles longer than 100 characters.
        return title.trim();
    }
}