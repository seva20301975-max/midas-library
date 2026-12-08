// Поиск MIDAS Library: статический индекс Pagefind (русский стемминг), без сервера и без генерации ответов.
// Запрос — естественная фраза: служебные слова убираются; если ничего не найдено, по очереди отбрасываются
// самые короткие слова. Это происходит в браузере читателя, запросы никуда не отправляются.
const STOP = new Set(("и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня еще нет о из ему теперь когда даже ну ли если уже или ни быть был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где есть надо ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под будет ж тогда кто этот того потому этого какой совсем ним здесь этом один почти мой тем чтобы нее сейчас были куда зачем всех никогда можно при наконец два об другой хоть после над больше тот через эти нас про всего них какая много разве три эту моя впрочем хорошо свою этой перед иногда лучше чуть том нельзя такой им более всегда конечно всю между это такое значит мне свое свой своя человек человека человеку нужно чтобы").split(" "));

const form = document.querySelector("#search-form");
const input = document.querySelector("#q");
const results = document.querySelector("#results");
const status = document.querySelector("#search-status");
const filtersBox = document.querySelector("#filters");
const suggest = document.querySelector("#suggest");
let pagefind;
let filters = {};

export function terms(q) {
  const all = (q.toLowerCase().replaceAll("ё", "е").match(/[\p{L}\p{N}-]+/gu) || []);
  const kept = all.filter(w => !STOP.has(w) && w.length > 1);
  return kept.length ? kept : all;
}

async function load() {
  if (!pagefind) {
    pagefind = await import("../pagefind/pagefind.js");
    await pagefind.options({ excerptLength: 30 });
    await pagefind.init();
  }
  return pagefind;
}

export async function query(q, filterSet = {}) {
  const pf = await load();
  let words = terms(q);
  const options = Object.keys(filterSet).length ? { filters: filterSet } : {};
  let res = await pf.search(words.join(" "), options);
  const tried = [words.join(" ")];
  while (res.results.length < 5 && words.length > 1) {
    const shortest = words.reduce((m, w) => (w.length < m.length ? w : m), words[0]);
    words = words.filter((w, i) => i !== words.indexOf(shortest));
    const more = await pf.search(words.join(" "), options);
    tried.push(words.join(" "));
    const seen = new Set(res.results.map(r => r.id));
    res = { results: res.results.concat(more.results.filter(r => !seen.has(r.id))) };
  }
  return { results: res.results, tried };
}

const PAGE = 20; // выдача порциями: «Показать ещё» добавляет следующие, фильтры и запрос сохраняются (R006.6)
let generation = 0;
let more;

async function render(hits, from, gen) {
  const items = [];
  for (const hit of hits.slice(from, from + PAGE)) {
    const d = await hit.data();
    if (gen !== generation) return []; // начат новый поиск — устаревшую порцию не показывать
    const li = document.createElement("li");
    const link = document.createElement("a");
    link.href = d.url;
    link.textContent = d.meta.title.replace(/ · MIDAS Library$/, "");
    const info = document.createElement("p");
    info.textContent = [d.meta.kind, d.meta.book].filter(Boolean).join(" · ");
    const excerpt = document.createElement("p");
    excerpt.innerHTML = d.excerpt; // Pagefind экранирует текст и добавляет только <mark>
    li.append(link, info, excerpt);
    items.push(li);
  }
  results.append(...items);
  return items;
}

function moreButton(hits, shown, gen, expanded) {
  more?.remove();
  more = null;
  status.textContent = `Найдено: ${hits.length}${expanded ? " (запрос расширен)" : ""}.` + (hits.length > shown ? ` Показаны первые ${shown}.` : "");
  if (hits.length <= shown) return;
  more = document.createElement("button");
  more.type = "button";
  more.className = "button more";
  more.textContent = `Показать ещё ${Math.min(PAGE, hits.length - shown)} из ${hits.length - shown}`;
  more.addEventListener("click", async () => {
    more.disabled = true;
    const items = await render(hits, shown, gen);
    if (gen !== generation) return;
    moreButton(hits, shown + items.length, gen, expanded);
    items[0]?.querySelector("a")?.focus(); // клавиатура продолжает с первого нового результата
  });
  results.after(more);
}

async function run(q) {
  const gen = ++generation;
  results.replaceChildren();
  more?.remove();
  more = null;
  if (!q.trim()) {
    status.textContent = "Введите вопрос или ключевое понятие.";
    suggest.hidden = false;
    return;
  }
  status.textContent = "Поиск…";
  try {
    const { results: hits, tried } = await query(q, selected());
    if (gen !== generation) return;
    if (!hits.length) {
      status.textContent = "Точного совпадения нет. Посмотрите близкие темы ниже — библиотека не придумывает ответы.";
      suggest.hidden = false;
      return;
    }
    suggest.hidden = true;
    const items = await render(hits, 0, gen);
    if (gen !== generation) return;
    moreButton(hits, items.length, gen, tried.length > 1);
  } catch (err) {
    status.textContent = "Поисковый индекс недоступен. Откройте библиотеку или вопросы.";
    suggest.hidden = false;
  }
}

function selected() {
  const out = {};
  for (const box of filtersBox.querySelectorAll("input:checked")) {
    (out[box.name] ||= []).push(box.value);
  }
  for (const k of Object.keys(out)) out[k] = { any: out[k] };
  return out;
}

async function buildFilters() {
  const pf = await load();
  filters = await pf.filters();
  for (const name of ["Тип", "Книга"]) {
    for (const value of Object.keys(filters[name] || {}).sort()) {
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.name = name;
      box.value = value;
      box.addEventListener("change", () => run(input.value));
      label.append(box, " " + value);
      filtersBox.append(label);
    }
  }
  filtersBox.hidden = false;
}

if (form) {
  input.value = new URLSearchParams(location.search).get("q") || "";
  form.addEventListener("submit", e => {
    e.preventDefault();
    const u = new URL(location.href);
    u.searchParams.set("q", input.value);
    history.replaceState(null, "", u);
    run(input.value);
  });
  buildFilters().catch(() => {}).finally(() => run(input.value));
}
window.midasSearch = query;
