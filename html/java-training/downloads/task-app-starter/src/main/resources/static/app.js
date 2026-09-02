import { createTask, findTasks, updateTask } from "./taskApi.js";

const form = document.querySelector("#task-form");
const input = document.querySelector("#title");
const status = document.querySelector("#status");
const list = document.querySelector("#task-list");
const submitButton = form.querySelector("button");

// TODO Exercise 2: Add a control that switches between all tasks and open tasks.

function render(tasks) {
  list.replaceChildren(...tasks.map((task) => {
    const item = document.createElement("li");
    item.classList.toggle("completed", task.completed);
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = task.completed;
    checkbox.setAttribute("aria-label", `${task.title}を完了にする`);
    checkbox.addEventListener("change", async () => {
      checkbox.disabled = true;
      try {
        await updateTask(task.id, checkbox.checked);
        await load();
      } catch (error) {
        console.error(error);
        checkbox.checked = !checkbox.checked;
        status.textContent = "更新に失敗しました";
      } finally {
        checkbox.disabled = false;
      }
    });
    const title = document.createElement("span");
    title.textContent = task.title;
    item.append(checkbox, title);
    return item;
  }));
}

async function load() {
  status.textContent = "読み込み中...";
  try {
    const tasks = await findTasks();
    render(tasks);
    status.textContent = tasks.length ? `${tasks.length}件` : "タスクはありません";
  } catch (error) {
    console.error(error);
    status.textContent = "読み込みに失敗しました";
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  submitButton.disabled = true;
  try {
    await createTask(input.value);
    form.reset();
    await load();
    input.focus();
  } catch (error) {
    console.error(error);
    status.textContent = "登録に失敗しました。入力を確認してください";
  } finally {
    submitButton.disabled = false;
  }
});

load();