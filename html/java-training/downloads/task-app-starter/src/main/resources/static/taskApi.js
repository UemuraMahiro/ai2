export function normalizeTitle(value) {
  const title = value.trim();
  if (!title) throw new Error("title is required");
  // TODO Exercise 1: Reject titles longer than 100 characters.
  return title;
}

async function request(path, options, fetcher = fetch) {
  const response = await fetcher(path, options);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export const findTasks = (fetcher) => request("/api/tasks", {}, fetcher);

export const createTask = (title, fetcher) => request("/api/tasks", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ title: normalizeTitle(title) })
}, fetcher);

export const updateTask = (id, completed, fetcher) => request(`/api/tasks/${id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ completed })
}, fetcher);

// TODO Exercise 4: Export a function that calls DELETE /api/tasks/{id}.