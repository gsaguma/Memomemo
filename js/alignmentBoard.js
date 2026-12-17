import { state } from './state.js';
import { els } from './ui.js';
import { idbSet } from './db.js';
import { replaceSegments, exportGroups } from './alignmentModel.js';

import { validTags, plainText } from './realignTmx.js';

const history = [];
const future = [];
let matches = [], matchIndex = -1;
const sides = ['source', 'target'];
const column = side => side === 'source' ? els.alSource : els.alTarget;
const label = side => side === 'source' ? 'Source' : 'Target';
const svg = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
let selected, drag, pending = [], frame;

export function clearBoard() {
    state.alignment = null;
    selected = drag = null;
    history.length = future.length = 0;
    els.alFind.value = '';
    els.alignResume.classList.add('hidden');
    for (const el of [els.alSource, els.alTarget, els.alLines]) el.replaceChildren();
}

export function openBoard(doc) {
    clearBoard();
    state.alignment = doc;
    if (!doc.tmx) {
        els.alignSourceLang.value = doc.sourceLang;
        els.alignTargetLang.value = doc.targetLang;
        els.alignSourceText.value = doc.source.join('\n');
        els.alignTargetText.value = doc.target.join('\n');
    }
    els.alignTitle.textContent = doc.tmx ? doc.tmx.name : 'Visual alignment';
    els.alLegend.textContent = doc.tmx ? '┄ Original' : '┄ Automatic';
    els.alignExportFormat.value = 'tmx';
    resume();
    render();
}

function resume() {
    els.alignError.classList.add('hidden');
    els.alignInputSection.classList.add('hidden');
    els.alignResume.classList.add('hidden');
    els.alignPreviewSection.classList.remove('hidden');
    scheduleLines();
}

function change(action) {
    const doc = state.alignment;
    future.length = 0;
    // Share immutable XML and provenance across undo states.
    history.push({
        ...doc, source: doc.source.slice(), target: doc.target.slice(),
        links: doc.links.map(link => ({ ...link })),
        tmx: doc.tmx && { ...doc.tmx, source: doc.tmx.source.slice(), target: doc.tmx.target.slice() }
    });
    if (history.length > 30) history.shift();
    action(doc);
    selected = null;
    render();
}

function render() {
    const doc = state.alignment;
    pending = [];
    for (const side of sides) {
        const counts = doc[side].map(() => ({ total: 0, auto: 0 }));
        for (const link of doc.links) {
            counts[link[side]].total++;
            if (!link.confirmed) counts[link[side]].auto++;
        }
        const rows = document.createDocumentFragment();
        doc[side].forEach((text, i) => {
            const { total, auto } = counts[i];
            if (!total) pending.push({ side, i });
            const style = !total ? 'al-wait' : auto ? 'al-auto' : 'al-ok';
            const row = document.createElement('button');
            row.type = 'button';
            row.className = 'al-segment';
            row.dataset.side = side;
            row.dataset.index = i;
            row.setAttribute('aria-pressed', 'false');
            const copy = document.createElement('span');
            copy.className = 'al-copy';
            const number = document.createElement('small');
            number.className = style;
            number.textContent = (i + 1) + (!total ? ' · Pending' : auto ? (doc.tmx ? ' · Original' : ' · Auto') : ' · ✓');
            const body = document.createElement('span');
            body.dir = 'auto';
            body.textContent = text;
            copy.append(number, body);
            const dot = document.createElement('span');
            dot.className = 'al-dot ' + style;
            dot.title = 'Drag to connect';
            row.append(copy, dot);
            rows.append(row);
        });
        column(side).replaceChildren(rows);
        const heading = side === 'source' ? els.alLeft : els.alRight;
        heading.textContent = label(side) + ' · ' + doc[side + 'Lang'] + ' (' + doc[side].length + ')';
    }
    const units = exportGroups(doc).length;
    els.alSummary.textContent = units + (units === 1 ? ' unit' : ' units') +
        ' · ' + doc.links.length + (doc.links.length === 1 ? ' link' : ' links') + ' · ' + pending.length + ' pending';
    els.alignError.classList.add('hidden');
    els.alUndo.disabled = !history.length;
    els.alRedo.disabled = !future.length;
    search();
    els.alPending.disabled = !pending.length;
    els.alClear.disabled = els.alignDownloadBtn.disabled = els.alignOpenInAppBtn.disabled = !doc.links.length;
    select(null);
    idbSet('alignedPairs', doc);
}

function select(item) {
    selected = item;
    const old = els.alBoard.querySelector('[aria-pressed="true"]');
    if (old) old.setAttribute('aria-pressed', 'false');
    if (item) column(item.side).children[item.i].setAttribute('aria-pressed', 'true');
    const doc = state.alignment;
    const links = item ? doc.links.filter(l => l[item.side] === item.i) : [];
    els.alUp.disabled = els.alDown.disabled = !item || item.side !== 'target';
    if (item?.side === 'target') {
        els.alUp.disabled = !doc.links.some(l => l.target >= item.i && l.source > 0);
        els.alDown.disabled = !doc.links.some(l => l.target >= item.i && l.source + 1 < doc.source.length);
    }
    els.alEdit.disabled = !item;
    els.alMerge.disabled = !item || item.i + 1 >= doc[item.side].length;
    els.alConfirm.disabled = !links.some(l => !l.confirmed);
    els.alUnlink.disabled = !links.length;
    els.alStatus.textContent = item
        ? label(item.side) + ' ' + (item.i + 1) + ' selected. Choose an opposite segment or use the toolbar.'
        : 'Select a translation to shift its links and those below it. Displaced segments stay pending.';
    scheduleLines();
}

function connect(a, b) {
    const source = a.side === 'source' ? a.i : b.i;
    const target = a.side === 'target' ? a.i : b.i;
    change(doc => {
        const link = doc.links.find(l => l.source === source && l.target === target);
        if (link) link.confirmed = true;
        else doc.links.push({ source, target, confirmed: true });
    });
}

function scheduleLines() {
    if (!frame) frame = requestAnimationFrame(drawLines);
}

function curve(x1, y1, x2, y2) {
    const mid = (x1 + x2) / 2;
    return 'M' + x1 + ' ' + y1 + ' C' + mid + ' ' + y1 + ' ' + mid + ' ' + y2 + ' ' + x2 + ' ' + y2;
}

function drawLines() {
    frame = null;
    const rect = els.alLines.getBoundingClientRect();
    if (!rect.width || !state.alignment) return;
    const centers = {};
    for (const side of sides) {
        centers[side] = Array.from(column(side).children, row => {
            const r = row.getBoundingClientRect();
            return r.top + r.height / 2 - rect.top;
        });
    }
    const fragment = document.createDocumentFragment();
    for (const link of state.alignment.links) {
        const a = centers.source[link.source], b = centers.target[link.target];
        if (Math.max(a, b) < 0 || Math.min(a, b) > rect.height) continue;
        const group = svg('g');
        group.classList.add(link.confirmed ? 'al-ok' : 'al-auto');
        if (selected && link[selected.side] === selected.i) group.classList.add('al-active');
        const title = svg('title');
        title.textContent = 'Remove link ' + (link.source + 1) + ' → ' + (link.target + 1);
        group.setAttribute('role', 'button');
        group.setAttribute('aria-label', title.textContent);
        group.setAttribute('tabindex', '0');
        const path = svg('path');
        path.setAttribute('d', curve(0, a, rect.width, b));
        const hit = path.cloneNode();
        hit.classList.add('al-hit');
        group.append(path, hit, title);
        const remove = () => change(doc => doc.links.splice(doc.links.indexOf(link), 1));
        group.onclick = remove;
        group.onkeydown = e => {
            if (['Enter', ' ', 'Delete'].includes(e.key)) {
                e.preventDefault();
                remove();
            }
        };
        fragment.append(group);
    }
    if (drag) {
        const draft = svg('path');
        draft.classList.add('al-draft');
        draft.setAttribute('d', curve(drag.side === 'source' ? 0 : rect.width,
            centers[drag.side][drag.i], drag.x - rect.left, drag.y - rect.top));
        fragment.append(draft);
    }
    els.alLines.replaceChildren(fragment);
}

function segment(el) {
    const row = el?.closest('.al-segment');
    return row && { side: row.dataset.side, i: Number(row.dataset.index) };
}

function choose(item) {
    if (!item) return;
    if (selected && selected.side !== item.side) connect(selected, item);
    else select(selected?.i === item.i ? null : item);
}

function edit(split) {
    const { side, i } = selected;
    const text = els.alText.value;
    const cursor = els.alText.selectionStart;
    const parts = split ? [text.slice(0, cursor).trim(), text.slice(cursor).trim()] : [text.trim()];
    if (parts.some(part => !part)) {
        els.alText.setCustomValidity(split ? 'Place the cursor inside the text.' : 'Enter a segment.');
        els.alText.reportValidity();
        return;
    }
    if (state.alignment.tmx && !validTags(state.alignment[side][i], parts)) {
        els.alText.setCustomValidity('Preserve all numbered tags in order.');
        els.alText.reportValidity();
        return;
    }
    els.alDialog.close();
    change(doc => replaceSegments(doc, side, i, 1, parts));
}

function search() {
    matches = [];
    matchIndex = -1;
    const term = els.alFind.value.trim().toLowerCase();
    for (const side of sides) {
        state.alignment[side].forEach((text, i) => {
            const value = state.alignment.tmx ? plainText(text) : text;
            const match = term && value.toLowerCase().includes(term);
            column(side).children[i].classList.toggle('al-match', Boolean(match));
            if (match) matches.push({ side, i });
        });
    }
    els.alNext.disabled = els.alPrev.disabled = !matches.length;
    els.alMatches.textContent = term ? matches.length + ' found' : '';
}

function moveMatch(step) {
    if (!matches.length) return;
    matchIndex = matchIndex < 0 ? (step > 0 ? 0 : matches.length - 1)
        : (matchIndex + step + matches.length) % matches.length;
    const item = matches[matchIndex];
    select(item);
    column(item.side).children[item.i].scrollIntoView({ block: 'nearest' });
    els.alMatches.textContent = (matchIndex + 1) + ' / ' + matches.length;
}

function shiftTargets(delta) {
    const start = selected.i;
    change(doc => {
        // Move the selected translation and all following ones by one source row.
        const shifted = doc.links.filter(l => l.target >= start)
            .map(l => ({ ...l, source: l.source + delta, confirmed: true }))
            .filter(l => l.source >= 0 && l.source < doc.source.length);
        const occupied = new Set(shifted.map(l => l.source));
        doc.links = doc.links.filter(l => l.target < start && !occupied.has(l.source)).concat(shifted);
    });
}

export function initBoard() {
    els.alFind.oninput = () => {
        select(null);
        search();
    };
    els.alFind.onkeydown = e => {
        if (e.key === 'Enter') moveMatch(e.shiftKey ? -1 : 1);
    };
    els.alNext.onclick = () => moveMatch(1);
    els.alPrev.onclick = () => moveMatch(-1);
    els.alUp.onclick = () => shiftTargets(-1);
    els.alDown.onclick = () => shiftTargets(1);
    els.alignResume.onclick = resume;
    els.alignBackBtn.addEventListener('click', () => {
        els.alignResume.classList.remove('hidden');
        if (state.alignment.tmx) return;
        els.alignSourceText.value = state.alignment.source.join('\n');
        els.alignTargetText.value = state.alignment.target.join('\n');
    });
    const board = els.alBoard;
    const synced = new WeakMap();
    for (const side of sides) {
        const here = column(side);
        const other = column(side === 'source' ? 'target' : 'source');
        here.onscroll = () => {
            scheduleLines();
            const previous = synced.get(here);
            synced.delete(here);
            if (!els.alSync.checked || here.scrollTop === previous) return;
            const fraction = here.scrollTop / Math.max(1, here.scrollHeight - here.clientHeight);
            other.scrollTop = fraction * (other.scrollHeight - other.clientHeight);
            synced.set(other, other.scrollTop);
        };
    }
    new ResizeObserver(scheduleLines).observe(board);
    board.onclick = e => {
        if (!e.target.closest('.al-dot')) choose(segment(e.target));
    };
    board.onkeydown = e => {
        if (e.key === 'Escape') select(null);
    };
    board.onpointerdown = e => {
        if (!e.target.closest('.al-dot') || e.button !== 0 || drag) return;
        e.preventDefault();
        board.setPointerCapture(e.pointerId);
        drag = { ...segment(e.target), x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    board.onpointermove = e => {
        if (drag?.id !== e.pointerId) return;
        drag.x = e.clientX;
        drag.y = e.clientY;
        scheduleLines();
    };
    board.onpointercancel = () => { drag = null; scheduleLines(); };
    board.onpointerup = e => {
        if (drag?.id !== e.pointerId) return;
        const start = drag;
        drag = null;
        const end = segment(document.elementFromPoint(e.clientX, e.clientY));
        if (end && end.side !== start.side) connect(start, end);
        else if (end && end.i === start.i) choose(start);
        scheduleLines();
    };
    els.alUndo.onclick = () => {
        future.push(state.alignment);
        state.alignment = history.pop();
        render();
    };
    els.alRedo.onclick = () => {
        history.push(state.alignment);
        state.alignment = future.pop();
        render();
    };
    els.alConfirm.onclick = () => change(doc => {
        for (const link of doc.links) if (link[selected.side] === selected.i) link.confirmed = true;
    });
    els.alUnlink.onclick = () => change(doc => {
        doc.links = doc.links.filter(l => l[selected.side] !== selected.i);
    });
    els.alClear.onclick = () => change(doc => { doc.links = []; });
    els.alPending.onclick = () => {
        const index = pending.findIndex(p => p.side === selected?.side && p.i === selected.i);
        const item = pending[(index + 1) % pending.length];
        select(item);
        const row = column(item.side).children[item.i];
        row.scrollIntoView({ block: 'nearest' });
        row.focus({ preventScroll: true });
    };
    els.alMerge.onclick = () => change(doc => {
        const { side, i } = selected;
        replaceSegments(doc, side, i, 2, [doc[side][i] + ' ' + doc[side][i + 1]]);
    });
    els.alText.oninput = () => els.alText.setCustomValidity('');
    els.alEdit.onclick = () => {
        els.alText.value = state.alignment[selected.side][selected.i];
        els.alText.setCustomValidity('');
        els.alTagHint.classList.toggle('hidden', !state.alignment.tmx || !els.alText.value.includes('⟦'));
        els.alDialog.showModal();
        els.alText.focus();
    };
    els.alCancel.onclick = () => els.alDialog.close();
    els.alSave.onclick = () => edit(false);
    els.alSplit.onclick = () => edit(true);
}
