// ==UserScript==
// @name         PKU Treehole 成绩增强
// @namespace    https://morrowmind.live/
// @version      0.1.0
// @description  为 Treehole 成绩页恢复 Arthals 风格的四分制着色，并支持等级制计入 GPA。
// @author       Mingtian Yang
// @match        https://treehole.pku.edu.cn/*
// @match        http://treehole.pku.edu.cn/*
// @grant        none
// @license       GPL-3.0-or-later
// ==/UserScript==

(() => {
  'use strict';

  const STORAGE = 'morrow-treehole-grade-enhancer';
  const LETTERS = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'F'];
  const PRESETS = {
    no_calculation: { name: '不参与计算', strategy: 'direct', values: {} },
    graduate: { name: '研究生', strategy: 'direct', values: { 'A+': 4, A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, 'C-': 1.7, 'D+': 1.3, D: 1, F: 0 } },
    guanghua: { name: '光华', strategy: 'score', values: { 'A+': 97, A: 92, 'A-': 87, 'B+': 82, B: 79, 'B-': 76, 'C+': 73, C: 69, 'C-': 65, 'D+': 62, D: 60, F: 30 } },
    life_sciences: { name: '生科', strategy: 'direct', values: { 'A+': 3.9, A: 3.9, 'A-': 3.9, 'B+': 3.4, B: 3.4, 'B-': 3.4, 'C+': 2.5, C: 2.5, 'C-': 2.5, 'D+': 1.5, D: 1.5, F: 0 } },
    foreign_languages: { name: '外院', strategy: 'score', values: { 'A+': 90, A: 90, 'A-': 87, 'B+': 83, B: 79, 'B-': 76, 'C+': 73, C: 70, 'C-': 66, 'D+': 63, D: 60, F: 30 } },
  };
  const DEFAULT_CUSTOM = { strategy: 'direct', values: { ...PRESETS.graduate.values } };
  let settings = readSettings();
  let observer;
  let renderTimer;

  function readSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE));
      return { colorMode: saved?.colorMode || 'gpa', preset: saved?.preset || 'no_calculation', custom: saved?.custom || DEFAULT_CUSTOM };
    } catch { return { colorMode: 'gpa', preset: 'no_calculation', custom: DEFAULT_CUSTOM }; }
  }
  function save() { localStorage.setItem(STORAGE, JSON.stringify(settings)); }
  function numericGpa(score) { return score >= 60 ? 4 - 3 * (100 - score) ** 2 / 1600 : 0; }
  function scoreToGpa(score) { return score >= 60 ? numericGpa(score) : null; }
  function gpa(score) {
    const value = String(score).trim().toUpperCase();
    if (/^\d+(\.\d+)?$/.test(value)) return numericGpa(Number(value));
    const preset = settings.preset === 'custom' ? settings.custom : PRESETS[settings.preset];
    if (!preset || !Object.hasOwn(preset.values, value)) return null;
    return preset.strategy === 'score' ? scoreToGpa(preset.values[value]) : preset.values[value];
  }
  function percentForColor(score) {
    const p = gpa(score);
    if (p === null) return null;
    if (settings.colorMode === 'gpa') return Math.max(0, Math.min(1, (p - 1) / 3));
    if (/^\d+(\.\d+)?$/.test(String(score).trim())) return Math.max(0, Math.min(1, (Number(score) - 60) / 40));
    const scorePreset = settings.preset === 'custom' ? settings.custom : PRESETS[settings.preset];
    return scorePreset?.strategy === 'score' ? Math.max(0, Math.min(1, (scorePreset.values[String(score).trim().toUpperCase()] - 60) / 40)) : Math.max(0, Math.min(1, (p - 1) / 3));
  }
  function courseFromRow(row) {
    const root = row.querySelector(':scope > .layout-row');
    const credit = Number(root?.querySelector('.layout-row-left .layout-vertical-up')?.textContent.trim());
    const score = root?.querySelector('.layout-row-right .layout-vertical-up')?.textContent.trim() || '';
    const name = root?.querySelector('.layout-row-middle .layout-vertical-up')?.textContent.trim().replace(/\s+/g, ' ') || '';
    const extra = [...row.querySelectorAll('.layout-vertical-extra p')].find(node => node.textContent.includes('成绩记录方式'))?.textContent || '';
    return { row, credit: Number.isFinite(credit) ? credit : 0, score, name, type: extra.replace(/\s+/g, ' ').trim() };
  }
  function coursesIn(block) { return [...block.querySelectorAll(':scope > .course-row')].map(courseFromRow); }
  function colorFor(score) {
    const p = percentForColor(score);
    if (p === null || Number(score) < 60) return 'linear-gradient(90deg, hsl(240 50% 92%), hsl(340 60% 88%))';
    const hue = 120 * p;
    return `linear-gradient(90deg, hsl(${hue} 97% 75%), hsl(${hue} 97% 70%) ${Math.max(p, .01) * 100}%, hsl(${hue} 57% 93%) ${Math.max(p, .01) * 100}%)`;
  }
  function calc(courses) {
    let credits = 0, sum = 0;
    courses.forEach(course => { const point = gpa(course.score); if (point !== null && course.credit > 0) { credits += course.credit; sum += course.credit * point; } });
    return { credits, gpa: credits ? sum / credits : null };
  }
  function apply() {
    const blocks = [...document.querySelectorAll('.semester-block')];
    if (!blocks.length) return;
    let all = [];
    blocks.forEach(block => {
      const courses = coursesIn(block); all = all.concat(courses);
      const result = calc(courses);
      courses.forEach(course => {
        course.row.classList.add('morrow-grade-course');
        course.row.style.setProperty('--morrow-grade-color', colorFor(course.score));
        course.row.dataset.morrowGpa = gpa(course.score)?.toFixed(3) || '不计入';
        course.row.querySelector('.layout-row-right .layout-vertical-up')?.setAttribute('data-morrow-gpa', course.row.dataset.morrowGpa);
      });
      let label = block.querySelector(':scope > .morrow-grade-semester-gpa');
      if (!label) { label = document.createElement('span'); label.className = 'morrow-grade-semester-gpa'; block.firstElementChild?.append(label); }
      const text = result.gpa === null ? '增强 GPA：—' : `增强 GPA：${result.gpa.toFixed(3)} · ${result.credits.toFixed(1)} 学分`;
      if (label.textContent !== text) label.textContent = text;
    });
    const total = calc(all); const totalNode = document.querySelector('#morrow-grade-total');
    if (totalNode) { const text = total.gpa === null ? '增强 GPA —' : `增强 GPA ${total.gpa.toFixed(3)} · ${total.credits.toFixed(1)} 学分`; if (totalNode.textContent !== text) totalNode.textContent = text; }
  }
  function scheduleApply() { clearTimeout(renderTimer); renderTimer = setTimeout(apply, 80); }
  function installUi() {
    if (document.querySelector('#morrow-grade-panel')) return;
    const panel = document.createElement('section'); panel.id = 'morrow-grade-panel';
    panel.innerHTML = `<div class="morrow-grade-title"><b>成绩增强</b><span id="morrow-grade-total">等待成绩加载</span></div><div class="morrow-grade-controls"><label>着色方式<select id="morrow-grade-color"><option value="gpa">四分制着色</option><option value="score">百分制着色</option></select></label><label>等级制换算<select id="morrow-grade-preset"><option value="no_calculation">不参与计算</option><option value="graduate">研究生</option><option value="guanghua">光华</option><option value="life_sciences">生科</option><option value="foreign_languages">外院</option><option value="custom">自定义</option></select></label><button id="morrow-grade-edit" type="button">编辑自定义规则</button><button id="morrow-grade-refresh" type="button">重新计算</button></div>`;
    const anchor = document.querySelector('.semester-block')?.parentElement || document.querySelector('#app') || document.body;
    anchor.prepend(panel);
    const color = panel.querySelector('#morrow-grade-color'); const preset = panel.querySelector('#morrow-grade-preset');
    color.value = settings.colorMode; preset.value = settings.preset;
    color.addEventListener('change', () => { settings.colorMode = color.value; save(); apply(); });
    preset.addEventListener('change', () => { settings.preset = preset.value; save(); if (settings.preset === 'custom') showEditor(); apply(); });
    panel.querySelector('#morrow-grade-edit').addEventListener('click', showEditor);
    panel.querySelector('#morrow-grade-refresh').addEventListener('click', apply);
  }
  function showEditor() {
    settings.preset = 'custom'; save(); const preset = document.querySelector('#morrow-grade-preset'); if (preset) preset.value = 'custom';
    const dialog = document.createElement('dialog'); dialog.className = 'morrow-grade-dialog';
    dialog.innerHTML = `<form method="dialog"><h2>自定义等级制换算</h2><p>选择“直接 GPA”时填 0–4；选择“折算百分制”时填 0–100，再使用北大绩点公式计算。</p><label class="morrow-grade-strategy"><input type="radio" name="strategy" value="direct" ${settings.custom.strategy === 'direct' ? 'checked' : ''}>直接 GPA</label><label class="morrow-grade-strategy"><input type="radio" name="strategy" value="score" ${settings.custom.strategy === 'score' ? 'checked' : ''}>折算百分制</label><div class="morrow-grade-grid">${LETTERS.map(letter => `<label>${letter}<input type="number" min="0" max="${settings.custom.strategy === 'direct' ? 4 : 100}" step="0.1" data-letter="${letter}" value="${settings.custom.values[letter] ?? ''}"></label>`).join('')}</div><footer><button value="cancel" type="button">取消</button><button value="default" type="submit">保存</button></footer></form>`;
    document.body.append(dialog); dialog.showModal();
    dialog.addEventListener('close', () => dialog.remove());
    dialog.querySelector('form').addEventListener('submit', event => { event.preventDefault(); const strategy = dialog.querySelector('input[name=strategy]:checked').value; const values = {}; dialog.querySelectorAll('[data-letter]').forEach(input => { values[input.dataset.letter] = Number(input.value); }); settings.custom = { strategy, values }; settings.preset = 'custom'; save(); dialog.close(); apply(); });
  }
  function injectCss() {
    const style = document.createElement('style'); style.textContent = `
      #morrow-grade-panel{box-sizing:border-box;max-width:1120px;margin:22px auto;padding:14px 18px;border:1px solid #d9dce4;border-radius:10px;background:#fff;box-shadow:0 5px 18px rgba(0,0,0,.07);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif;color:#202124}#morrow-grade-panel *{box-sizing:border-box}.morrow-grade-title{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:12px}.morrow-grade-title b{font-size:17px}.morrow-grade-title span{font:600 15px ui-monospace,SFMono-Regular,Menlo,monospace;color:#174ea6}.morrow-grade-controls{display:flex;flex-wrap:wrap;gap:10px;align-items:end}.morrow-grade-controls label{display:grid;gap:4px;font-size:12px;color:#5f6368}.morrow-grade-controls select,.morrow-grade-controls button{height:32px;border:1px solid #c7cbd1;border-radius:6px;background:#fff;padding:0 9px;color:#202124;font-size:13px}.morrow-grade-controls button{cursor:pointer}.morrow-grade-controls button:hover{border-color:#1a73e8;color:#1a73e8}.morrow-grade-course>.layout-row{background:var(--morrow-grade-color)!important;transition:background .2s}.morrow-grade-course>.layout-row:hover{filter:brightness(.98)}.morrow-grade-course[data-morrow-gpa] .layout-row-right .layout-vertical-up::after{content:" · " attr(data-morrow-gpa);font-size:.72em;color:#555}.morrow-grade-semester-gpa{display:block;padding:0 10px 9px;text-align:right;font:600 12px ui-monospace,SFMono-Regular,Menlo,monospace;color:#174ea6}.morrow-grade-dialog{width:min(540px,calc(100vw - 32px));border:0;border-radius:12px;padding:0;box-shadow:0 20px 70px rgba(0,0,0,.32)}.morrow-grade-dialog::backdrop{background:rgba(0,0,0,.35)}.morrow-grade-dialog form{padding:22px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif}.morrow-grade-dialog h2{margin:0 0 8px}.morrow-grade-dialog p{color:#5f6368;font-size:13px;line-height:1.55}.morrow-grade-strategy{margin-right:16px;font-size:14px}.morrow-grade-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:18px}.morrow-grade-grid label{display:grid;gap:4px;font:13px ui-monospace,monospace}.morrow-grade-grid input{width:100%;padding:7px;border:1px solid #c7cbd1;border-radius:5px}.morrow-grade-dialog footer{display:flex;justify-content:flex-end;gap:8px;margin-top:20px}.morrow-grade-dialog button{border:1px solid #c7cbd1;border-radius:6px;padding:8px 14px;background:#fff;cursor:pointer}.morrow-grade-dialog button[type=submit]{background:#1a73e8;border-color:#1a73e8;color:#fff}@media(max-width:640px){#morrow-grade-panel{margin:12px 8px}.morrow-grade-title{display:block}.morrow-grade-title span{display:block;margin-top:4px}.morrow-grade-grid{grid-template-columns:repeat(2,1fr)}}`;
    document.head.append(style);
  }
  function start() {
    injectCss(); installUi(); scheduleApply();
    observer = new MutationObserver(() => { installUi(); scheduleApply(); });
    observer.observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
