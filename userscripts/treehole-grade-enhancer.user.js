// ==UserScript==
// @name         PKU Treehole 成绩查看器（Arthals 风格）
// @namespace    https://morrowmind.live/
// @version      0.2.0
// @description  读取 Treehole 官方成绩页数据，并以独立的 Arthals 风格界面显示、着色和计算等级制 GPA。
// @author       Mingtian Yang
// @match        https://treehole.pku.edu.cn/*
// @match        http://treehole.pku.edu.cn/*
// @grant        none
// @license       GPL-3.0-or-later
// ==/UserScript==

/*
 * This userscript is a GPL-3.0-or-later derivative work inspired by
 * zhuozhiyongde/Grade-Huh-Moe. Treehole remains the source of the data;
 * this script never sends credentials or grade data anywhere.
 */
(() => {
  'use strict';

  const STORE = 'morrow-treehole-grade-viewer-v2';
  const LETTERS = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'F'];
  const PRESETS = {
    no_calculation: { label: '不参与计算', strategy: 'direct', values: {} },
    graduate: { label: '研究生', strategy: 'direct', values: { 'A+': 4, A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, 'C-': 1.7, 'D+': 1.3, D: 1, F: 0 } },
    guanghua: { label: '光华', strategy: 'score', values: { 'A+': 97, A: 92, 'A-': 87, 'B+': 82, B: 79, 'B-': 76, 'C+': 73, C: 69, 'C-': 65, 'D+': 62, D: 60, F: 30 } },
    life_sciences: { label: '生科', strategy: 'direct', values: { 'A+': 3.9, A: 3.9, 'A-': 3.9, 'B+': 3.4, B: 3.4, 'B-': 3.4, 'C+': 2.5, C: 2.5, 'C-': 2.5, 'D+': 1.5, D: 1.5, F: 0 } },
    foreign_languages: { label: '外院', strategy: 'score', values: { 'A+': 90, A: 90, 'A-': 87, 'B+': 83, B: 79, 'B-': 76, 'C+': 73, C: 70, 'C-': 66, 'D+': 63, D: 60, F: 30 } },
  };
  const fallbackCustom = { strategy: 'direct', values: { ...PRESETS.graduate.values } };
  let state = loadState();
  let host, shadow, launcher, watch;

  function loadState() {
    try { const saved = JSON.parse(localStorage.getItem(STORE)); return { preset: saved?.preset || 'no_calculation', color: saved?.color || 'gpa', hide: !!saved?.hide, collapsed: !!saved?.collapsed, custom: saved?.custom || fallbackCustom }; }
    catch { return { preset: 'no_calculation', color: 'gpa', hide: false, collapsed: false, custom: fallbackCustom }; }
  }
  function persist() { localStorage.setItem(STORE, JSON.stringify(state)); }
  function q(root, selector) { return root.querySelector(selector); }
  function text(root, selector) { return q(root, selector)?.textContent.replace(/\s+/g, ' ').trim() || ''; }
  function number(value) { return /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : null; }
  function numericGpa(score) { return score >= 60 ? 4 - 3 * (100 - score) ** 2 / 1600 : 0; }
  function letterGpa(score) {
    const rule = state.preset === 'custom' ? state.custom : PRESETS[state.preset];
    const value = rule?.values[String(score).toUpperCase()];
    if (value === undefined) return null;
    return rule.strategy === 'score' ? (value >= 60 ? numericGpa(value) : null) : value;
  }
  function gpa(score) { const value = number(String(score)); return value === null ? letterGpa(score) : numericGpa(value); }
  function scoreForColor(score, point) {
    const numeric = number(String(score)); if (numeric !== null) return numeric;
    const rule = state.preset === 'custom' ? state.custom : PRESETS[state.preset];
    if (rule?.strategy === 'score') return rule.values[String(score).toUpperCase()] ?? null;
    return point === null ? null : point >= 4 ? 100 : (-40 * Math.sqrt(3) * Math.sqrt(4 - point) + 300) / 3;
  }
  function color(score) {
    const point = gpa(score); const value = state.color === 'gpa' ? (point === null ? null : (point - 1) / 3) : (() => { const s = scoreForColor(score, point); return s === null ? null : (s - 60) / 40; })();
    if (value === null) return 'hsl(240 50% 90%)';
    if (number(String(score)) !== null && number(String(score)) < 60) return 'hsl(340 60% 65%)';
    return `hsl(${120 * Math.max(0, Math.min(1, value))} ${state.color === 'gpa' ? 57 : 60}% 65%)`;
  }
  function readPage() {
    return [...document.querySelectorAll('.semester-block')].map(block => {
      const header = q(block, ':scope > div:first-child');
      const term = text(header, '.layout-row-middle .layout-vertical-up') || '未命名学期';
      const courses = [...block.querySelectorAll(':scope > .course-row')].map(row => {
        const layout = q(row, ':scope > .layout-row');
        const detail = [...row.querySelectorAll('.layout-vertical-extra p')].find(p => p.textContent.includes('成绩记录方式'))?.textContent.replace(/\s+/g, ' ').trim() || '';
        return { name: text(layout, '.layout-row-middle .layout-vertical-up'), type: text(layout, '.layout-row-middle .layout-vertical-down'), credit: Number(text(layout, '.layout-row-left .layout-vertical-up')) || 0, score: text(layout, '.layout-row-right .layout-vertical-up'), detail };
      });
      return { term, courses };
    });
  }
  function calculate(courses) { let credits = 0, sum = 0; courses.forEach(course => { const point = gpa(course.score); if (point !== null && course.credit) { credits += course.credit; sum += point * course.credit; } }); return { credits, gpa: credits ? sum / credits : null }; }
  function escape(value) { return String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]); }
  function render() {
    if (!shadow) return; const semesters = readPage(); if (!semesters.length) return;
    const all = semesters.flatMap(item => item.courses), total = calculate(all);
    shadow.innerHTML = `<style>${styles()}</style><main class="app ${state.hide ? 'hide-text' : ''}"><header><div class="headline"><span></span><h1>PKU 成绩查询</h1><span></span></div><p>数据直接来自当前 Treehole 官方成绩页 · 仅在本机浏览器处理</p></header><section class="controller"><button data-action="reload">↻ 刷新官方页面</button><button data-action="hide">${state.hide ? '◉ 显示文字' : '⊘ 隐藏文字'}</button><button data-action="color">▣ ${state.color === 'gpa' ? '百分制着色' : '四分制着色'}</button><button data-action="collapse">${state.collapsed ? '⊕ 展开学期' : '⊖ 折叠学期'}</button><label>等级制换算规则：<select data-action="preset">${Object.entries(PRESETS).map(([id, item]) => `<option value="${id}" ${state.preset === id ? 'selected' : ''}>${item.label}</option>`).join('')}<option value="custom" ${state.preset === 'custom' ? 'selected' : ''}>自定义</option></select></label>${state.preset === 'custom' ? '<button data-action="edit">✎ 编辑规则</button>' : ''}<button class="close" data-action="close" aria-label="返回官方页面">×</button></section><section class="overall"><div><b>${total.gpa === null ? '—' : total.gpa.toFixed(3)}</b><span>增强 GPA</span></div><div><b>${total.credits.toFixed(1)}</b><span>计入学分</span></div><div><b>${all.length}</b><span>课程数量</span></div></section><section class="semesters">${semesters.map(semester => semesterHtml(semester)).join('')}</section><footer>绩点公式 <em>GPA(x) = 4 − 3 × (100 − x)² ÷ 1600</em><br>等级制预设与着色逻辑参考 Arthals 的 Grade-Huh-Moe；结果仅供参考。</footer></main>`;
    bind();
  }
  function semesterHtml(semester) {
    const summary = calculate(semester.courses);
    return `<article class="semester ${state.collapsed ? 'collapsed' : ''}"><button class="semester-head" data-action="semester"><span>${escape(semester.term)}</span><b>${summary.gpa === null ? 'GPA —' : `GPA ${summary.gpa.toFixed(3)}`}</b><i>⌄</i></button><div class="courses">${semester.courses.map(course => { const point = gpa(course.score); return `<article class="course" style="--course-color:${color(course.score)}"><div class="credit"><b>${course.credit}</b><small>学分</small></div><div class="course-info"><b>${escape(course.name)}</b><span>${escape(course.type)}${course.detail ? ` · ${escape(course.detail.replace('成绩记录方式：', ''))}` : ''}</span></div><div class="grade"><b>${escape(course.score)}</b><small>${point === null ? '不计入' : point.toFixed(3)}</small></div></article>`; }).join('')}</div></article>`;
  }
  function bind() {
    shadow.querySelectorAll('[data-action]').forEach(node => node.addEventListener('click', event => {
      const action = node.dataset.action;
      if (action === 'reload') location.reload();
      if (action === 'hide') { state.hide = !state.hide; persist(); render(); }
      if (action === 'color') { state.color = state.color === 'gpa' ? 'score' : 'gpa'; persist(); render(); }
      if (action === 'collapse') { state.collapsed = !state.collapsed; persist(); render(); }
      if (action === 'semester') node.closest('.semester').classList.toggle('collapsed');
      if (action === 'edit') editCustom();
      if (action === 'close') close();
    }));
    const select = q(shadow, '[data-action="preset"]'); select.addEventListener('change', () => { state.preset = select.value; persist(); if (state.preset === 'custom') editCustom(); else render(); });
  }
  function editCustom() {
    const form = `<div class="modal-backdrop"><form class="modal"><h2>自定义等级制转换</h2><p>“直接 GPA”填 0–4；“折算百分制”填 0–100 后按北大公式计算。</p><label class="radio"><input name="strategy" type="radio" value="direct" ${state.custom.strategy === 'direct' ? 'checked' : ''}> 直接 GPA</label><label class="radio"><input name="strategy" type="radio" value="score" ${state.custom.strategy === 'score' ? 'checked' : ''}> 折算百分制</label><div class="grid">${LETTERS.map(letter => `<label>${letter}<input data-letter="${letter}" type="number" step="0.1" value="${state.custom.values[letter] ?? ''}"></label>`).join('')}</div><footer><button type="button" data-modal="cancel">取消</button><button type="submit">保存</button></footer></form></div>`;
    q(shadow, '.app').insertAdjacentHTML('beforeend', form); const modal = q(shadow, '.modal-backdrop');
    q(modal, '[data-modal="cancel"]').addEventListener('click', () => { modal.remove(); render(); });
    q(modal, 'form').addEventListener('submit', event => { event.preventDefault(); const values = {}; modal.querySelectorAll('[data-letter]').forEach(input => values[input.dataset.letter] = Number(input.value)); state.custom = { strategy: q(modal, 'input[name="strategy"]:checked').value, values }; state.preset = 'custom'; persist(); render(); });
  }
  function open() { host.style.display = 'block'; launcher.style.display = 'none'; render(); }
  function close() { host.style.display = 'none'; launcher.style.display = 'block'; }
  function styles() { return `:host{all:initial}.app{position:fixed;inset:0;z-index:2147483646;overflow:auto;background:#333;color:#fff;font-family:Segoe UI,Microsoft YaHei,sans-serif;line-height:1.45}.app *{box-sizing:border-box}.app header,.controller,.overall,.semesters,.app footer{width:min(800px,calc(100% - 32px));margin-left:auto;margin-right:auto}.app header{padding:25px 0 12px}.headline{display:flex;align-items:center;gap:16px}.headline span{height:1px;flex:1;background:rgba(255,255,255,.6)}h1{margin:0;font-size:24px;font-weight:400;letter-spacing:.2em}.app header p{margin:12px 0 0;text-align:center;color:#ddd;font-size:13px}.controller{display:flex;flex-wrap:wrap;justify-content:center;gap:12px 20px;padding:16px 0;color:lightblue;font-size:13px}.controller button{border:0;background:transparent;color:lightblue;padding:0;font:inherit;cursor:pointer}.controller button:hover{color:#fff}.controller label{display:flex;align-items:center;gap:6px}.controller select{border:1px solid lightblue;border-radius:4px;background:transparent;color:lightblue;padding:3px 22px 3px 7px}.controller option{background:#333;color:#fff}.controller .close{position:fixed;right:18px;top:15px;font-size:28px;color:#fff}.overall{display:flex;justify-content:center;gap:42px;padding:10px 0 22px}.overall div{display:grid;text-align:center}.overall b{font:600 25px ui-monospace,SFMono-Regular,Menlo,monospace;color:lightblue}.overall span{margin-top:2px;color:#ccc;font-size:12px}.semester{margin:14px 0;border:1px solid rgba(255,255,255,.22);border-radius:10px;overflow:hidden}.semester-head{display:flex;width:100%;align-items:center;gap:14px;border:0;background:rgba(255,255,255,.12);color:#fff;padding:13px 16px;text-align:left;cursor:pointer;font:inherit}.semester-head span{flex:1;font-size:18px}.semester-head b{font:13px ui-monospace,monospace;color:lightblue}.semester-head i{font-style:normal;transition:transform .15s}.collapsed .semester-head i{transform:rotate(-90deg)}.collapsed .courses{display:none}.course{display:grid;grid-template-columns:62px 1fr 85px;align-items:center;min-height:72px;border-top:1px solid rgba(0,0,0,.12);background:linear-gradient(90deg,rgba(255,255,255,.19),var(--course-color));color:#111}.credit,.grade{display:grid;text-align:center}.credit b,.grade b{font-size:27px;font-weight:500}.credit small,.grade small{font-size:11px}.course-info{display:grid;padding:12px 10px}.course-info b{font-size:19px;font-weight:500}.course-info span{margin-top:3px;font-size:12px}.hide-text .course>*{color:transparent!important;text-shadow:0 0 8px rgba(0,0,0,.6)}.hide-text .course{user-select:none}.app footer{padding:28px 0 45px;color:#ddd;text-align:center;font-size:12px}.app footer em{font-family:Georgia,serif;color:lightblue}.modal-backdrop{position:fixed;inset:0;z-index:2;display:grid;place-items:center;background:rgba(0,0,0,.58)}.modal{width:min(510px,calc(100% - 28px));padding:20px;border-radius:10px;background:#fff;color:#222}.modal h2{margin:0}.modal p{color:#666;font-size:13px}.radio{margin-right:15px;font-size:14px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:18px}.grid label{display:grid;gap:4px;font:13px ui-monospace,monospace}.grid input{width:100%;border:1px solid #bbb;border-radius:4px;padding:7px}.modal footer{display:flex;justify-content:flex-end;gap:8px;width:auto;margin:18px 0 0;padding:0}.modal button{border:1px solid #aaa;border-radius:5px;background:#fff;padding:7px 13px;cursor:pointer}.modal button[type=submit]{border-color:#1a73e8;background:#1a73e8;color:#fff}@media(max-width:600px){.app header,.controller,.overall,.semesters,.app footer{width:calc(100% - 20px)}.controller{gap:10px 14px}.overall{gap:18px}.course{grid-template-columns:50px 1fr 68px}.credit b,.grade b{font-size:21px}.course-info b{font-size:16px}.course-info span{font-size:10px}}`; }
  function init() {
    if (host || !document.querySelector('.semester-block')) return;
    host = document.createElement('div'); host.id = 'morrow-treehole-grade-viewer'; document.body.append(host); shadow = host.attachShadow({ mode: 'open' });
    launcher = document.createElement('button'); launcher.textContent = '打开成绩增强视图'; launcher.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;border:0;border-radius:999px;background:#333;color:#fff;padding:10px 14px;box-shadow:0 4px 14px #0006;cursor:pointer'; launcher.addEventListener('click', open); document.body.append(launcher);
    open(); watch?.disconnect();
  }
  function waitForGrades() { watch = new MutationObserver(init); watch.observe(document.documentElement, { childList: true, subtree: true }); init(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', waitForGrades, { once: true }); else waitForGrades();
})();
