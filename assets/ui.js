// Необязательные удобства (без JavaScript весь текст и все ссылки доступны). Ничего не отправляется на сервер.
for (const el of document.querySelectorAll("[data-copy]")) {
  if (!navigator.clipboard) break;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "copy";
  button.textContent = el.tagName === "BLOCKQUOTE" ? "Скопировать цитату" : "Скопировать ссылку";
  button.addEventListener("click", async () => {
    await navigator.clipboard.writeText(el.innerText.trim());
    button.textContent = "Скопировано";
  });
  el.after(button);
}

// Вопрос по главе передаётся странице диалога через память вкладки, а не через адрес.
for (const link of document.querySelectorAll("[data-ask-chapter]")) {
  link.addEventListener("click", () => sessionStorage.setItem("midas.chapter", link.dataset.askChapter));
}

// Размер текста и место чтения — только в этом браузере.
const store = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* хранилище выключено */ } },
};
const tools = document.querySelector("[data-reading]");
const article = document.querySelector("article.book-text");
if (tools && article) {
  const sizes = [1, 1.125, 1.25, 1.4, 1.6];
  let size = Number(store.get("midas.textSize") || 1);
  if (!(size >= 0 && size < sizes.length)) size = 1;
  const apply = () => { article.style.fontSize = sizes[size] + "rem"; };
  const button = (label, step) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "copy"; b.textContent = label;
    b.addEventListener("click", () => { size = Math.min(sizes.length - 1, Math.max(0, size + step)); store.set("midas.textSize", size); apply(); });
    return b;
  };
  tools.append("Текст: ", button("мельче", -1), " ", button("крупнее", 1));
  apply();

  const key = "midas.place." + tools.dataset.reading;
  const saved = store.get(key);
  const target = saved && document.getElementById(saved);
  if (target && !location.hash) {
    const back = document.createElement("a");
    back.href = "#" + saved; back.textContent = "Продолжить с места остановки";
    tools.append(" ", back);
  }
  const blocks = Array.from(article.children);
  let timer;
  addEventListener("scroll", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const first = blocks.find(b => b.getBoundingClientRect().bottom > 0);
      if (first && first !== blocks[0]) store.set(key, first.id);
    }, 400);
  }, { passive: true });
}

// Пути познания (R006.7): отметки шагов «начато / освоено / вернуться» — только в этом браузере, сбрасываются кнопкой.
const MARKS = [["started", "начато"], ["done", "освоено"], ["later", "вернуться"]];
const routeKey = id => "midas.route." + id;
const readRoute = id => { try { const v = JSON.parse(store.get(routeKey(id)) || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
const countMarks = (marks, n) => {
  const c = { started: 0, done: 0, later: 0 };
  for (const v of Object.values(marks)) if (v in c) c[v] += 1;
  return `освоено ${c.done} из ${n}` + (c.started ? ` · начато ${c.started}` : "") + (c.later ? ` · вернуться ${c.later}` : "");
};
for (const box of document.querySelectorAll("[data-route]")) {
  const id = box.dataset.route;
  const steps = Array.from(box.querySelectorAll("[data-step]"));
  const summary = box.querySelector("[data-route-summary]");
  let marks = readRoute(id);
  const reset = document.createElement("button");
  reset.type = "button"; reset.className = "copy"; reset.textContent = "Сбросить отметки";
  const show = () => {
    summary.textContent = "Ваши отметки: " + countMarks(marks, steps.length) + ". ";
    summary.append(reset);
    summary.hidden = !Object.keys(marks).length; // без отметок — только кнопки у шагов
    for (const li of steps) {
      for (const b of li.querySelectorAll("[data-mark]")) b.setAttribute("aria-pressed", String(marks[li.dataset.step] === b.dataset.mark));
      li.dataset.state = marks[li.dataset.step] || "";
    }
  };
  steps.forEach((li, i) => {
    const group = document.createElement("p");
    group.className = "step-marks";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", `Отметка шага ${i + 1}`);
    for (const [value, label] of MARKS) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "copy"; b.dataset.mark = value; b.textContent = label;
      b.addEventListener("click", () => {
        if (marks[li.dataset.step] === value) delete marks[li.dataset.step]; else marks[li.dataset.step] = value;
        store.set(routeKey(id), JSON.stringify(marks));
        show();
      });
      group.append(b, " ");
    }
    li.append(group);
  });
  reset.addEventListener("click", () => {
    marks = {};
    try { localStorage.removeItem(routeKey(id)); } catch { /* хранилище выключено */ }
    show();
  });
  show();
}
for (const el of document.querySelectorAll("[data-route-summary-for]")) {
  const marks = readRoute(el.dataset.routeSummaryFor);
  if (Object.keys(marks).length) el.textContent = " · ваши отметки: " + countMarks(marks, Number(el.dataset.steps));
}

// Смыслы книги (R0064): фильтр списка по теме, уровню и форме; без JavaScript виден весь список.
for (const form of document.querySelectorAll("[data-filter-form]")) {
  const list = document.querySelector("[data-filter-list]");
  const count = document.querySelector("[data-filter-count]");
  if (!list) continue;
  const items = Array.from(list.children);
  const apply = () => {
    const want = {};
    for (const s of form.querySelectorAll("select[data-filter]")) if (s.value) want[s.dataset.filter] = s.value;
    let shown = 0;
    for (const li of items) {
      const ok = Object.entries(want).every(([k, v]) => (li.dataset[k] || "").split(" ").includes(v));
      li.hidden = !ok;
      if (ok) shown += 1;
    }
    if (count) count.textContent = `Показано: ${shown} из ${items.length}`;
  };
  form.addEventListener("change", apply);
  form.addEventListener("reset", () => setTimeout(apply));
  form.addEventListener("submit", e => e.preventDefault());
  form.hidden = false;
}

// Личное избранное (R006.4): только в этом браузере; ни сети, ни счётчиков, ни публичной популярности. Очищается кнопкой.
const FAV = "midas.favorites";
const readFav = () => { try { const v = JSON.parse(store.get(FAV) || "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; } };
const favList = document.querySelector("[data-fav-list]");
const favButtons = [];
const renderFav = () => {
  const fav = readFav();
  for (const [el, b] of favButtons) {
    const on = el.dataset.fav in fav;
    b.setAttribute("aria-pressed", String(on));
    b.textContent = on ? "★ В избранном" : "☆ В избранное";
    b.setAttribute("aria-label", (on ? "Убрать из избранного: " : "В избранное: ") + (el.dataset.favTitle || ""));
  }
  if (!favList) return;
  const ul = favList.querySelector("ul");
  ul.replaceChildren();
  for (const [key, v] of Object.entries(fav)) {
    if (!v || typeof v.u !== "string" || /^[a-z]+:|^\/\//i.test(v.u)) continue; // только адреса этого сайта
    const li = document.createElement("li");
    const link = document.createElement("a");
    link.href = favList.dataset.favRoot + v.u; link.textContent = String(v.t || key);
    li.append(link);
    ul.append(li);
  }
  if (ul.children.length) {
    const clear = document.createElement("button");
    clear.type = "button"; clear.className = "copy"; clear.textContent = "Очистить избранное";
    clear.addEventListener("click", () => {
      try { localStorage.removeItem(FAV); } catch { /* хранилище выключено */ }
      renderFav();
      const h1 = document.querySelector("main h1");
      if (h1) { h1.tabIndex = -1; h1.focus(); } // список скрыт — фокус не теряется
    });
    const li = document.createElement("li");
    li.append(clear);
    ul.append(li);
  }
  favList.hidden = !ul.children.length;
};
for (const el of document.querySelectorAll("[data-fav]")) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "copy fav";
  b.addEventListener("click", () => {
    const fav = readFav();
    if (el.dataset.fav in fav) delete fav[el.dataset.fav]; else fav[el.dataset.fav] = { t: el.dataset.favTitle, u: el.dataset.favUrl };
    store.set(FAV, JSON.stringify(fav));
    renderFav();
  });
  el.append(b);
  favButtons.push([el, b]);
}
renderFav();
