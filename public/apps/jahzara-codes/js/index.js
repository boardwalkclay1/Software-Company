"use strict";

const COURSES = [
  {
    id: "html",
    title: "HTML Foundations",
    description: "Build the structure of a webpage.",
    icon: "</>",
    colorClass: "html-color",
    file: "./data/html.json"
  },
  {
    id: "css",
    title: "CSS Styling",
    description: "Make your webpages look amazing.",
    icon: "#",
    colorClass: "css-color",
    file: "./data/css.json"
  },
  {
    id: "javascript",
    title: "JavaScript",
    description: "Make websites interactive.",
    icon: "JS",
    colorClass: "js-color",
    file: "./data/javascript.json"
  },
  {
    id: "json",
    title: "JSON Bonus",
    description: "Learn how data connects to JavaScript.",
    icon: "{}",
    colorClass: "json-color",
    file: "./data/json.json"
  }
];

const STORAGE_KEY = "jahzara-academy-progress-v1";

const DEFAULT_CODE = {
  html: `<h1>Hello, Jahzara!</h1>
<p id="message">Click the button below.</p>
<button id="hello-button">Click Me!</button>`,

  css: `body {
  font-family: Arial, sans-serif;
  text-align: center;
  padding: 30px;
  background: #f5efff;
}

h1 {
  color: #7656d6;
}

button {
  padding: 12px 20px;
  border: none;
  border-radius: 8px;
  background: #7656d6;
  color: white;
  cursor: pointer;
}`,

  js: `const button = document.querySelector("#hello-button");
const message = document.querySelector("#message");

button.addEventListener("click", () => {
  message.textContent = "You made JavaScript work!";
});`
};

const state = {
  courses: {},
  activeCourse: null,
  activeLessonIndex: 0,
  completed: loadProgress()
};

const elements = {
  courseGrid: document.querySelector("#course-grid"),
  overallProgress: document.querySelector("#overall-progress"),
  learningArea: document.querySelector("#learning-area"),
  activeCourseLabel: document.querySelector("#active-course-label"),
  lessonTitle: document.querySelector("#lesson-title"),
  lessonList: document.querySelector("#lesson-list"),
  lessonContent: document.querySelector("#lesson-content"),
  previousLesson: document.querySelector("#previous-lesson"),
  nextLesson: document.querySelector("#next-lesson"),
  completeLesson: document.querySelector("#complete-lesson"),
  htmlEditor: document.querySelector("#html-editor"),
  cssEditor: document.querySelector("#css-editor"),
  jsEditor: document.querySelector("#js-editor"),
  codePreview: document.querySelector("#code-preview")
};

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved && typeof saved === "object" && !Array.isArray(saved)
      ? saved
      : {};
  } catch {
    return {};
  }
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.completed));
  } catch (error) {
    console.warn("Progress could not be saved:", error);
  }
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);

  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;

  return element;
}

function getLessons(courseId) {
  return state.courses[courseId]?.lessons || [];
}

function getLessonKey(courseId, lesson, index) {
  return `${courseId}:${lesson.id || index}`;
}

function isCompleted(courseId, lesson, index) {
  return state.completed[getLessonKey(courseId, lesson, index)] === true;
}

function updateOverallProgress() {
  let completed = 0;
  let total = 0;

  for (const course of COURSES) {
    const lessons = getLessons(course.id);

    total += lessons.length;

    lessons.forEach((lesson, index) => {
      if (isCompleted(course.id, lesson, index)) {
        completed++;
      }
    });
  }

  elements.overallProgress.textContent =
    `${completed} of ${total} lessons completed`;
}

function renderCourses() {
  elements.courseGrid.replaceChildren();

  for (const course of COURSES) {
    const lessons = getLessons(course.id);

    const completedCount = lessons.filter((lesson, index) =>
      isCompleted(course.id, lesson, index)
    ).length;

    const button = createElement("button", "course-card");
    button.type = "button";

    const icon = createElement(
      "span",
      `course-icon ${course.colorClass}`,
      course.icon
    );

    const heading = createElement("h3", "", course.title);
    const description = createElement("p", "", course.description);

    const count = createElement(
      "span",
      "course-count",
      lessons.length
        ? `${completedCount}/${lessons.length} lessons completed`
        : "Lessons coming soon"
    );

    button.append(icon, heading, description, count);

    button.addEventListener("click", () => openCourse(course.id));

    elements.courseGrid.append(button);
  }

  updateOverallProgress();
}

function openCourse(courseId) {
  const course = COURSES.find(item => item.id === courseId);
  if (!course) return;

  state.activeCourse = courseId;
  state.activeLessonIndex = 0;

  elements.activeCourseLabel.textContent = course.title;
  elements.learningArea.hidden = false;

  renderLesson();

  elements.learningArea.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

function renderLessonList() {
  const courseId = state.activeCourse;
  const lessons = getLessons(courseId);

  elements.lessonList.replaceChildren();

  if (!lessons.length) {
    elements.lessonList.append(
      createElement(
        "p",
        "",
        "This course is ready for its lesson data."
      )
    );
    return;
  }

  lessons.forEach((lesson, index) => {
    const button = createElement(
      "button",
      "lesson-button",
      `${index + 1}. ${lesson.title || "Untitled Lesson"}`
    );

    button.type = "button";

    if (index === state.activeLessonIndex) {
      button.classList.add("active");
    }

    if (isCompleted(courseId, lesson, index)) {
      button.classList.add("completed");
    }

    button.addEventListener("click", () => {
      state.activeLessonIndex = index;
      renderLesson();
    });

    elements.lessonList.append(button);
  });
}

function addLessonParagraph(parent, text) {
  if (typeof text !== "string" || !text.trim()) return;

  parent.append(createElement("p", "", text));
}

function renderLesson() {
  const courseId = state.activeCourse;
  const lessons = getLessons(courseId);
  const index = state.activeLessonIndex;
  const lesson = lessons[index];

  renderLessonList();
  elements.lessonContent.replaceChildren();

  if (!lesson) {
    elements.lessonTitle.textContent = "Lessons coming soon";
    elements.lessonContent.append(
      createElement(
        "p",
        "",
        "We'll add this course's lessons inside its JSON data file."
      )
    );

    elements.previousLesson.disabled = true;
    elements.nextLesson.disabled = true;
    elements.completeLesson.disabled = true;
    return;
  }

  elements.lessonTitle.textContent = lesson.title || "Untitled Lesson";

  addLessonParagraph(elements.lessonContent, lesson.description);

  if (Array.isArray(lesson.explanation)) {
    lesson.explanation.forEach(text => {
      addLessonParagraph(elements.lessonContent, text);
    });
  } else {
    addLessonParagraph(elements.lessonContent, lesson.explanation);
  }

  if (typeof lesson.code === "string" && lesson.code.trim()) {
    const heading = createElement("h3", "", "Code Example");
    const pre = document.createElement("pre");
    const code = document.createElement("code");

    code.textContent = lesson.code;
    pre.append(code);

    elements.lessonContent.append(heading, pre);
  }

  const connection = createElement("div", "lesson-connection");
  connection.append(
    createElement("h3", "", "How It Connects")
  );

  addLessonParagraph(
    connection,
    lesson.connection ||
      "Think about how HTML, CSS, JavaScript, and JSON work together."
  );

  elements.lessonContent.append(connection);

  if (lesson.challenge) {
    elements.lessonContent.append(
      createElement("h3", "", "Your Challenge")
    );

    addLessonParagraph(elements.lessonContent, lesson.challenge);
  }

  if (lesson.playground && typeof lesson.playground === "object") {
    elements.htmlEditor.value =
      lesson.playground.html ?? DEFAULT_CODE.html;

    elements.cssEditor.value =
      lesson.playground.css ?? DEFAULT_CODE.css;

    elements.jsEditor.value =
      lesson.playground.js ?? DEFAULT_CODE.js;

    runCode();
  }

  elements.previousLesson.disabled = index === 0;
  elements.nextLesson.disabled = index >= lessons.length - 1;
  elements.completeLesson.disabled = false;

  elements.completeLesson.textContent =
    isCompleted(courseId, lesson, index)
      ? "Completed ✓"
      : "Mark Complete ✓";
}

function completeCurrentLesson() {
  const courseId = state.activeCourse;
  const index = state.activeLessonIndex;
  const lesson = getLessons(courseId)[index];

  if (!lesson) return;

  state.completed[getLessonKey(courseId, lesson, index)] = true;

  saveProgress();
  renderLesson();
  renderCourses();
}

function changeLesson(direction) {
  const lessons = getLessons(state.activeCourse);
  const nextIndex = state.activeLessonIndex + direction;

  if (nextIndex < 0 || nextIndex >= lessons.length) return;

  state.activeLessonIndex = nextIndex;
  renderLesson();
}

function escapeClosingTags(value, tag) {
  const pattern = new RegExp(`</${tag}`, "gi");
  return String(value).replace(pattern, `<\\/${tag}`);
}

function runCode() {
  const html = elements.htmlEditor.value;
  const css = escapeClosingTags(elements.cssEditor.value, "style");
  const js = escapeClosingTags(elements.jsEditor.value, "script");

  const documentCode = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}</style>
</head>
<body>
${html}
<script>
try {
${js}
} catch (error) {
  const message = document.createElement("pre");
  message.style.color = "red";
  message.textContent = "JavaScript error: " + error.message;
  document.body.append(message);
}
<\/script>
</body>
</html>`;

  elements.codePreview.srcdoc = documentCode;
}

async function loadCourses() {
  await Promise.all(
    COURSES.map(async course => {
      try {
        const response = await fetch(course.file);

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();

        if (!data || !Array.isArray(data.lessons)) {
          throw new Error("Invalid lesson data format");
        }

        state.courses[course.id] = data;
      } catch (error) {
        console.warn(`Could not load ${course.file}:`, error);
        state.courses[course.id] = { lessons: [] };
      }
    })
  );

  renderCourses();
}

function initialize() {
  elements.htmlEditor.value = DEFAULT_CODE.html;
  elements.cssEditor.value = DEFAULT_CODE.css;
  elements.jsEditor.value = DEFAULT_CODE.js;

  document.querySelector("#start-learning").addEventListener(
    "click",
    () => openCourse("html")
  );

  document.querySelector("#back-to-courses").addEventListener(
    "click",
    () => {
      elements.learningArea.hidden = true;

      document.querySelector("#courses-title").scrollIntoView({
        behavior: "smooth"
      });
    }
  );

  elements.previousLesson.addEventListener(
    "click",
    () => changeLesson(-1)
  );

  elements.nextLesson.addEventListener(
    "click",
    () => changeLesson(1)
  );

  elements.completeLesson.addEventListener(
    "click",
    completeCurrentLesson
  );

  document.querySelector("#run-code").addEventListener(
    "click",
    runCode
  );

  runCode();
  loadCourses();
}

initialize();
