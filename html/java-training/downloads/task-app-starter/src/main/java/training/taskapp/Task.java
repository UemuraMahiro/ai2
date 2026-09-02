package training.taskapp;

public record Task(long id, String title, boolean completed) {
    public Task complete(boolean completed) {
        return new Task(id, title, completed);
    }
}