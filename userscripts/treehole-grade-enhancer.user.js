// ==UserScript==
// @name         PKU Treehole 成绩查看器（Arthals 风格）
// @namespace    https://morrowmind.live/
// @version      0.3.0
// @description  用 Arthals Grade-Huh-Moe 风格查看 Treehole 成绩，支持着色与等级制 GPA。
// @author       Mingtian Yang
// @match        https://treehole.pku.edu.cn/*
// @match        http://treehole.pku.edu.cn/*
// @grant        none
// @license       GPL-3.0-or-later
// ==/UserScript==

(() => {
  'use strict';

  const STORAGE_KEY = 'morrow-treehole-grade-viewer-v3';
  const LETTERS = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'F'];
  const PRESETS = {
    no_calculation: { label: '不参与计算', strategy: 'direct', values: {} },
    graduate: { label: '研究生', strategy: 'direct', values: { 'A+': 4, A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, 'C-': 1.7, 'D+': 1.3, D: 1, F: 0 } },
    guanghua: { label: '光华', strategy: 'score', values: { 'A+': 97, A: 92, 'A-': 87, 'B+': 82, B: 79, 'B-': 76, 'C+': 73, C: 69, 'C-': 65, 'D+': 62, D: 60, F: 30 } },
    life_sciences: { label: '生科', strategy: 'direct', values: { 'A+': 3.9, A: 3.9, 'A-': 3.9, 'B+': 3.4, B: 3.4, 'B-': 3.4, 'C+': 2.5, C: 2.5, 'C-': 2.5, 'D+': 1.5, D: 1.5, F: 0 } },
    foreign_languages: { label: '外院', strategy: 'score', values: { 'A+': 90, A: 90, 'A-': 87, 'B+': 83, B: 79, 'B-': 76, 'C+': 73, C: 70, 'C-': 66, 'D+': 63, D: 60, F: 30 } },
  };
  const DEFAULT_CUSTOM = { strategy: 'direct', values: { ...PRESETS.graduate.values } };

  let state = loadState();
  let host;
  let shadow;
  let launcher;

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return {
        preset: saved?.preset || 'no_calculation',
        colorMode: saved?.colorMode || 'gpa',
        hideText: Boolean(saved?.hideText),
        collapseAll: Boolean(saved?.collapseAll),
        custom: saved?.custom || DEFAULT_CUSTOM,
      };
    } catch {
      return { preset: 'no_calculation', colorMode: 'gpa', hideText: false, collapseAll: false, custom: DEFAULT_CUSTOM };
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function text(node, selector) {
    return node.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim() || '';
  }

  function numeric(value) {
    return /^-?\d+(\.\d+)?$/.test(String(value).trim()) ? Number(value) : null;
  }

  function percentageToGpa(score) {
    return score >= 60 ? 4 - (3 * (100 - score) ** 2) / 1600 : 0;
  }

  function courseGpa(score) {
    const percent = numeric(score);
    if (percent !== null) return percentageToGpa(percent);

    const rule = state.preset === 'custom' ? state.custom : PRESETS[state.preset];
    const value = rule?.values[String(score).trim().toUpperCase()];
    if (value === undefined) return null;
    return rule.strategy === 'score' ? (value >= 60 ? percentageToGpa(value) : null) : value;
  }

  function colorProgress(score) {
    const point = courseGpa(score);
    if (point === null) return null;

    if (state.colorMode === 'gpa') return Math.max(0, Math.min(1, (point - 1) / 3));

    const directScore = numeric(score);
    if (directScore !== null) return Math.max(0, Math.min(1, (directScore - 60) / 40));
    const rule = state.preset === 'custom' ? state.custom : PRESETS[state.preset];
    const converted = rule?.strategy === 'score'
      ? rule.values[String(score).trim().toUpperCase()]
      : point >= 4 ? 100 : (-40 * Math.sqrt(3) * Math.sqrt(4 - point) + 300) / 3;
    return Math.max(0, Math.min(1, (converted - 60) / 40));
  }

  function scoreGradient(score) {
    const progress = colorProgress(score);
    if (progress === null || (numeric(score) !== null && numeric(score) < 60)) {
      return 'linear-gradient(to right, hsl(240 50% 90%), hsl(240 50% 90%) 1%, hsl(340 60% 65%) 1%)';
    }
    const hue = 120 * progress;
    const saturation = state.colorMode === 'gpa' ? 97 : 100;
    const width = `${Math.max(progress, 0.01) * 100}%`;
    return `linear-gradient(to right, hsl(${hue} ${saturation}% 75%), hsl(${hue} ${saturation}% 70%) ${width}, hsl(${hue} ${state.colorMode === 'gpa' ? 57 : 60}% 65%) ${width})`;
  }

  function summaryColor(gpa) {
    if (gpa === null) return 'hsl(240 50% 90%)';
    const progress = state.colorMode === 'gpa'
      ? Math.max(0, Math.min(1, (gpa - 1) / 3))
      : Math.max(0, Math.min(1, ((gpa >= 4 ? 100 : (-40 * Math.sqrt(3) * Math.sqrt(4 - gpa) + 300) / 3) - 60) / 40));
    return `hsl(${120 * progress} ${state.colorMode === 'gpa' ? 97 : 100}% 70%)`;
  }

  function getGrades() {
    return [...document.querySelectorAll('.semester-block')].map(block => {
      const header = block.querySelector(':scope > div:first-child');
      const courses = [...block.querySelectorAll(':scope > .course-row')].map(row => {
        const layout = row.querySelector(':scope > .layout-row');
        const mode = [...row.querySelectorAll('.layout-vertical-extra p')]
          .find(item => item.textContent.includes('成绩记录方式'))?.textContent.replace(/\s+/g, ' ').trim() || '';
        return {
          name: text(layout, '.layout-row-middle .layout-vertical-up'),
          details: text(layout, '.layout-row-middle .layout-vertical-down'),
          credit: Number(text(layout, '.layout-row-left .layout-vertical-up')) || 0,
          score: text(layout, '.layout-row-right .layout-vertical-up'),
          mode: mode.replace('成绩记录方式：', ''),
        };
      });
      return { name: text(header, '.layout-row-middle .layout-vertical-up') || '未命名学期', courses };
    });
  }

  function calculate(courses) {
    let credits = 0;
    let points = 0;
    courses.forEach(course => {
      const value = courseGpa(course.score);
      if (value !== null && course.credit) {
        credits += course.credit;
        points += value * course.credit;
      }
    });
    return { credits, gpa: credits ? points / credits : null };
  }

  function escape(value) {
    return String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
  }

  function sortedCourses(courses) {
    return [...courses].sort((a, b) => {
      const gpaDifference = (courseGpa(b.score) ?? 0) - (courseGpa(a.score) ?? 0);
      return gpaDifference || b.credit - a.credit || a.name.localeCompare(b.name, 'zh-Hans');
    });
  }

  function renderCourse(course) {
    const gpa = courseGpa(course.score);
    return `<article class="course" style="background:${scoreGradient(course.score)}">
      <div class="side"><b>${course.credit}</b><small>学分</small></div>
      <div class="middle"><b>${escape(course.name)}</b><small>${escape(course.details)}${course.mode ? ` · ${escape(course.mode)}` : ''}</small></div>
      <div class="side right"><b>${escape(course.score)}</b><small>${gpa === null ? '不计入' : gpa.toFixed(3)}</small></div>
    </article>`;
  }

  function renderSemester(semester) {
    const courses = sortedCourses(semester.courses);
    const result = calculate(courses);
    return `<section class="semester ${state.collapseAll ? 'collapsed' : ''}">
      <button class="semester-head" data-action="toggle-semester" style="background:${summaryColor(result.gpa)}">
        <div class="side"><b>${result.credits.toFixed(1)}</b><small>学分</small></div>
        <div class="middle"><b>${escape(semester.name)}</b><small>共 ${courses.length} 门课程 · 按绩点降序</small></div>
        <div class="side right"><b>${result.gpa === null ? '-.---' : result.gpa.toFixed(3)}</b><small>增强 GPA</small></div>
      </button>
      <div class="courses">${courses.map(renderCourse).join('')}</div>
    </section>`;
  }

  function renderOverall(courses) {
    const result = calculate(courses);
    return `<section class="semester overall">
      <div class="semester-head" style="background:${summaryColor(result.gpa)}">
        <div class="side"><b>${result.credits.toFixed(1)}</b><small>学分</small></div>
        <div class="middle"><b>总绩点</b><small>共 ${courses.length} 门课程</small></div>
        <div class="side right"><b>${result.gpa === null ? '-.---' : result.gpa.toFixed(3)}</b><small>增强 GPA</small></div>
      </div>
    </section>`;
  }

  function render() {
    const semesters = getGrades();
    if (!semesters.length) return;
    const allCourses = semesters.flatMap(semester => semester.courses);
    shadow.innerHTML = `<style>${styles}</style><main class="app ${state.hideText ? 'hide-text' : ''}">
      <section class="controller">
        <button data-action="refresh">↻ 刷新</button>
        <button data-action="hide">${state.hideText ? '◉ 显示文字' : '⊘ 隐藏文字'}</button>
        <button data-action="color">▣ ${state.colorMode === 'gpa' ? '百分制着色' : '四分制着色'}</button>
        <button data-action="collapse">${state.collapseAll ? '⊕ 展开学期' : '⊖ 折叠学期'}</button>
        <label>等级制换算规则：<select data-action="preset">${presetOptions()}</select></label>
        ${state.preset === 'custom' ? '<button data-action="edit">✎</button>' : ''}
        <button class="close" data-action="close">×</button>
      </section>
      <p class="updated">数据来自当前 Treehole 官方成绩页 · 同一学期内已按绩点降序排列</p>
      <section class="semesters">${semesters.map(renderSemester).join('')}${renderOverall(allCourses)}</section>
      <footer>绩点公式 <em>GPA(x) = 4 − 3 × (100 − x)² ÷ 1600</em><br>等级制预设与着色逻辑来自 Arthals 的 Grade-Huh-Moe；结果仅供参考。</footer>
    </main>`;
    bindEvents();
  }

  function presetOptions() {
    return `${Object.entries(PRESETS).map(([key, value]) => `<option value="${key}" ${state.preset === key ? 'selected' : ''}>${value.label}</option>`).join('')}<option value="custom" ${state.preset === 'custom' ? 'selected' : ''}>自定义</option>`;
  }

  function bindEvents() {
    shadow.querySelectorAll('[data-action]').forEach(element => element.addEventListener('click', () => {
      const action = element.dataset.action;
      if (action === 'refresh') location.reload();
      if (action === 'hide') { state.hideText = !state.hideText; saveState(); render(); }
      if (action === 'color') { state.colorMode = state.colorMode === 'gpa' ? 'score' : 'gpa'; saveState(); render(); }
      if (action === 'collapse') { state.collapseAll = !state.collapseAll; saveState(); render(); }
      if (action === 'toggle-semester') element.closest('.semester').classList.toggle('collapsed');
      if (action === 'edit') openCustomEditor();
      if (action === 'close') closeViewer();
    }));
    shadow.querySelector('[data-action="preset"]').addEventListener('change', event => {
      state.preset = event.target.value;
      saveState();
      if (state.preset === 'custom') openCustomEditor(); else render();
    });
  }

  function openCustomEditor() {
    const editor = document.createElement('div');
    editor.className = 'modal-backdrop';
    editor.innerHTML = `<form class="modal"><h2>自定义等级制转换</h2><p>“直接 GPA”填 0–4；“折算百分制”填 0–100 后按北大公式计算。</p>
      <label class="radio"><input name="strategy" type="radio" value="direct" ${state.custom.strategy === 'direct' ? 'checked' : ''}> 直接 GPA</label>
      <label class="radio"><input name="strategy" type="radio" value="score" ${state.custom.strategy === 'score' ? 'checked' : ''}> 折算百分制</label>
      <div class="grid">${LETTERS.map(letter => `<label>${letter}<input data-letter="${letter}" type="number" step="0.1" value="${state.custom.values[letter] ?? ''}"></label>`).join('')}</div>
      <footer><button type="button" data-cancel>取消</button><button type="submit">保存</button></footer></form>`;
    shadow.querySelector('.app').append(editor);
    editor.querySelector('[data-cancel]').addEventListener('click', () => { editor.remove(); render(); });
    editor.querySelector('form').addEventListener('submit', event => {
      event.preventDefault();
      const values = {};
      editor.querySelectorAll('[data-letter]').forEach(input => { values[input.dataset.letter] = Number(input.value); });
      state.custom = { strategy: editor.querySelector('input[name="strategy"]:checked').value, values };
      state.preset = 'custom';
      saveState();
      render();
    });
  }

  function openViewer() { host.style.display = 'block'; launcher.style.display = 'none'; render(); }
  function closeViewer() { host.style.display = 'none'; launcher.style.display = 'block'; }

  function start() {
    if (host || !document.querySelector('.semester-block')) return;
    host = document.createElement('div');
    host.id = 'morrow-treehole-grade-viewer';
    document.body.append(host);
    shadow = host.attachShadow({ mode: 'open' });
    launcher = document.createElement('button');
    launcher.textContent = '打开成绩增强视图';
    launcher.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;border:0;border-radius:999px;background:#333;color:#fff;padding:10px 14px;box-shadow:0 4px 14px #0006;cursor:pointer';
    launcher.addEventListener('click', openViewer);
    document.body.append(launcher);
    openViewer();
  }

  const styles = `
    :host { all: initial; }
    .app { position:fixed; inset:0; z-index:2147483646; overflow:auto; background:#333; color:#fff; font-family:Segoe UI,Microsoft YaHei,sans-serif; line-height:1.45; }
    .app * { box-sizing:border-box; }
    .controller,.updated,.semesters,.app footer { width:min(800px,calc(100% - 32px)); margin-left:auto; margin-right:auto; }
    .controller { display:flex; flex-wrap:wrap; justify-content:center; align-items:center; gap:12px 24px; margin-top:30px; color:lightblue; font-size:13px; }
    .controller button { border:0; background:none; color:lightblue; padding:0; font:inherit; cursor:pointer; }
    .controller button:hover { color:#fff; }
    .controller label { display:inline-flex; align-items:center; gap:6px; }
    .controller select { border:1px solid lightblue; border-radius:4px; background:transparent; color:lightblue; padding:3px 20px 3px 7px; }
    .controller option { background:#333; color:#fff; }
    .controller .close { position:fixed; right:20px; top:16px; color:#fff; font-size:28px; }
    .updated { margin-top:17px; color:#ddd; text-align:center; font-size:12px; }
    .semesters { font-size:19px; }
    .semester { margin-top:32px; }
    .semester-head { display:flex; width:100%; padding:4px 6px; border:0; color:#000; text-align:left; text-shadow:0 0 3px #fff; cursor:pointer; font:inherit; box-shadow:0 0 6px rgba(0,0,0,.8); position:sticky; top:0; z-index:2; }
    .side { flex:0 0 3.5em; min-width:0; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; padding:.15rem 0; }
    .middle { flex:1; min-width:0; display:flex; flex-direction:column; align-items:flex-start; justify-content:center; padding:.15rem 0; }
    .side b,.middle b { width:100%; font-size:1em; line-height:1.1; font-weight:600; }
    .side small,.middle small { width:100%; margin-top:.35em; font-size:60%; line-height:1.1; }
    .right { max-width:4em; }
    .right b,.right small { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .courses { margin:0 16px; }
    .course { display:flex; padding:4px 6px; color:#000; text-shadow:0 0 3px #fff; box-shadow:0 -1px 0 #7f7f7f; }
    .course .middle { cursor:pointer; }
    .hide-text .course .middle,.hide-text .course .right { opacity:0; }
    .overall { margin-bottom:18px; }
    .app footer { padding:28px 0 45px; color:#ddd; text-align:center; font-size:12px; }
    .app footer em { font-family:Georgia,serif; color:lightblue; }
    .modal-backdrop { position:fixed; inset:0; z-index:4; display:grid; place-items:center; background:rgba(0,0,0,.58); }
    .modal { width:min(510px,calc(100% - 28px)); padding:20px; border-radius:10px; background:#fff; color:#222; }
    .modal h2 { margin:0; }.modal p { color:#666; font-size:13px; }.radio { margin-right:15px; font-size:14px; }
    .grid { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; margin-top:18px; }.grid label { display:grid; gap:4px; font:13px ui-monospace,monospace; }.grid input { width:100%; border:1px solid #bbb; border-radius:4px; padding:7px; }
    .modal footer { display:flex; justify-content:flex-end; gap:8px; width:auto; margin:18px 0 0; padding:0; }.modal button { border:1px solid #aaa; border-radius:5px; background:#fff; padding:7px 13px; cursor:pointer; }.modal button[type=submit] { border-color:#1a73e8; background:#1a73e8; color:#fff; }
    @media(max-width:600px) { .controller,.updated,.semesters,.app footer { width:calc(100% - 20px); }.controller { gap:10px 14px; }.courses { margin:0 8px; }.semester { margin-top:24px; }.semesters { font-size:16px; }.course { padding:4px; }.side { flex-basis:3.5em; } }
  `;

  const watch = new MutationObserver(start);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { watch.observe(document.documentElement, { childList:true, subtree:true }); start(); }, { once:true });
  else { watch.observe(document.documentElement, { childList:true, subtree:true }); start(); }
})();
