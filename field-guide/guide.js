"use strict";

const select = selector => document.querySelector(selector);
const topics = [...document.querySelectorAll(".answers section:not(#methods)")];
const questions = [...document.querySelectorAll(".answers details")];
const search = select("#query");
const expand = select("#expand");
const clear = select("#reset");
const theme = select("#theme");

theme.hidden = false;
theme.addEventListener("click", () => {
  const paper = document.body.dataset.theme === "slate";
  document.body.dataset.theme = paper ? "paper" : "slate";
  theme.textContent = paper ? "Slate view" : "Paper view";
});

function updateExpand() {
  const allOpen = questions.every(item => item.hidden || item.open);
  expand.textContent = allOpen ? "Collapse all" : "Expand all";
}

function filter() {
  const query = search.value.trim().toLowerCase();
  const words = query.split(/\s+/);
  const number = query.match(/^(?:(?:q|experiment)\s*|#)?(0?[1-9]|[12]\d|3[0-5])$/);
  let count = 0;
  for (const item of questions) {
    const text = (item.id + " " + item.textContent + " " + item.parentElement.querySelector("h2").textContent).toLowerCase();
    item.hidden = number
      ? item.id !== "q" + number[1].padStart(2, "0")
      : !words.every(word => text.includes(word));
    if (!item.hidden) count++;
  }
  for (const section of topics) {
    section.hidden = !section.querySelector("details:not([hidden])");
  }
  select("#status").textContent = count ? count + (count === 1 ? " question" : " questions") : "No matching questions";
  clear.hidden = !search.value;
  expand.hidden = !count;
  updateExpand();
}

function reset() {
  search.value = "";
  filter();
}

select(".tools").hidden = false;
search.addEventListener("input", filter);
clear.addEventListener("click", () => { reset(); search.focus(); });
expand.addEventListener("click", () => {
  const open = questions.some(item => !item.hidden && !item.open);
  for (const item of questions) if (!item.hidden) item.open = open;
  updateExpand();
});
for (const item of questions) item.addEventListener("toggle", updateExpand);

function reveal() {
  const target = document.getElementById(location.hash.slice(1));
  if (!target) return;
  if (topics.includes(target) || questions.includes(target)) reset();
  if (questions.includes(target)) target.open = true;
  target.scrollIntoView({ block: "start", behavior: "instant" });
}
window.addEventListener("hashchange", reveal);
for (const link of document.querySelectorAll('a[href^="#"]')) {
  link.addEventListener("click", () => {
    if (link.hash === location.hash) reveal();
  });
}
reveal();

let beforePrint;
window.addEventListener("beforeprint", () => {
  beforePrint = questions.filter(item => !item.open);
  for (const item of beforePrint) if (!item.hidden) item.open = true;
});
window.addEventListener("afterprint", () => {
  for (const item of beforePrint || []) item.open = false;
});
