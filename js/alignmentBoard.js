import { state } from './state.js';
import { els } from './ui.js';
import { idbSet } from './db.js';
import { SegmentColumn } from './segmentColumn.js';
import { linkChange, segmentChange, applyChange, countGroups } from './alignmentModel.js';

import { validTags, plainText } from './realignTmx.js';

const history = [];
const future = [];
let matches = [], matchIndex = -1;
const sides = ['source', 'target'];
const column = side => side === 'source' ? els.alSource : els.alTarget;
const label = side => side === 'source' ? 'Source' : 'Target';
const svg = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
const lines = new Map();
const synced = new WeakMap();
const highlights = { source: new Set(), target: new Set() };
let selected, drag, draft, frame, incident, units;
let views = {};

export function clearBoard() {
    exitExpanded();
    state.alignment = null;
    selected = drag = draft = incident = null;
    views = {};
    lines.clear();
    matches = [];
    for (const side of sides) highlights[side].clear();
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
    els.alignTitle.title = els.alignTitle.textContent;
    els.alLegend.textContent = doc.tmx ? '┄ Original' : '┄ Automatic';
    els.alignExportFormat.value = 'tmx';
    resume();
    for (const side of sides) {
        views[side] = new SegmentColumn(column(side), side, doc[side].length, updateRow);
    }
    indexLinks();
    refresh();
}

function resume() {
    els.alignError.classList.add('hidden');
    els.alignInputSection.classList.add('hidden');
    els.alignResume.classList.add('hidden');
    els.alignPreviewSection.classList.remove('hidden');
    scheduleLines();
}

function change(op) {
    if (!op.side && !op.before.length && !op.after.length) return;
    future.length = 0;
    history.push(op);
    if (history.length > 30) history.shift();
    apply(op);
}

function apply(op, reverse = false) {
    const doc = state.alignment;
    applyChange(doc, op, reverse);
    const removed = reverse ? op.after : op.before;
    const added = reverse ? op.before : op.after;
    if (op.side && op.oldText.length !== op.newText.length) {
        views[op.side].splice(op.index, (reverse ? op.newText : op.oldText).length,
            (reverse ? op.oldText : op.newText).length);
        indexLinks();
    } else {
        for (const edge of removed) indexLink(edge.link, false);
        for (const edge of added) indexLink(edge.link, true);
    }
    refresh(op);
}

// Store incident links by endpoint so scrolling only visits visible connections.
function indexLink(link, add) {
    for (const side of sides) {
        const i = link[side];
        const other = side === 'source' ? link.target : link.source;
        const index = incident[side];
        if (add) {
            if (!index.has(i)) index.set(i, new Map());
            index.get(i).set(other, link);
        } else {
            const links = index.get(i);
            links.delete(other);
            if (!links.size) index.delete(i);
        }
    }
}

function indexLinks() {
    incident = { source: new Map(), target: new Map() };
    for (const link of state.alignment.links) indexLink(link, true);
}

function updateRow(row, side, i) {
    const doc = state.alignment;
    const links = incident[side].get(i);
    const auto = links && [...links.values()].some(l => !l.confirmed);
    const style = !links ? 'al-wait' : auto ? 'al-auto' : 'al-ok';
    const copy = row.firstElementChild;
    const number = copy.firstElementChild;
    if (number.className !== style) {
        number.className = style;
        number.textContent = (i + 1) + (!links ? ' · Pending' : auto ? (doc.tmx ? ' · Original' : ' · Auto') : ' · ✓');
        row.lastElementChild.className = 'al-dot ' + style;
    }
    const body = copy.lastElementChild;
    if (body.textContent !== doc[side][i]) body.textContent = doc[side][i];
    const pressed = String(selected?.side === side && selected.i === i);
    if (row.getAttribute('aria-pressed') !== pressed) row.setAttribute('aria-pressed', pressed);
    row.classList.toggle('al-match', highlights[side].has(i));
}

function refresh(op) {
    const doc = state.alignment;
    const pending = doc.source.length + doc.target.length - incident.source.size - incident.target.size;
    if (!op || op.side) {
        for (const side of sides) {
            const heading = side === 'source' ? els.alLeft : els.alRight;
            const value = label(side) + ' · ' + doc[side + 'Lang'] + ' (' + doc[side].length + ')';
            if (heading.textContent !== value) heading.textContent = value;
        }
        search();
    }
    if (!op || !op.confirmOnly) units = countGroups(doc);
    const summary = units + (units === 1 ? ' unit' : ' units') +
        ' · ' + doc.links.length + (doc.links.length === 1 ? ' link' : ' links') + ' · ' + pending + ' pending';
    if (els.alSummary.textContent !== summary) els.alSummary.textContent = summary;
    els.alignError.classList.add('hidden');
    els.alUndo.disabled = !history.length;
    els.alRedo.disabled = !future.length;
    els.alPending.disabled = !pending;
    els.alClear.disabled = els.alignDownloadBtn.disabled = els.alignOpenInAppBtn.disabled = !doc.links.length;
    select(null);
    for (const side of sides) views[side].paint();
    idbSet('alignedPairs', doc);
}

function select(item) {
    selected = item;
    const doc = state.alignment;
    const links = item ? [...(incident[item.side].get(item.i)?.values() || [])] : [];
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

function confirmLinks(links) {
    const unconfirmed = links.filter(link => !link.confirmed);
    if (!unconfirmed.length) return select(null);
    const { before } = linkChange(state.alignment, unconfirmed, []);
    const after = before.map(({ i, link }) => ({ i, link: { ...link, confirmed: true } }));
    change({ before, after, confirmOnly: true });
}

function connect(a, b) {
    const source = a.side === 'source' ? a.i : b.i;
    const target = a.side === 'target' ? a.i : b.i;
    const existing = incident.source.get(source)?.get(target);
    if (existing) confirmLinks([existing]);
    else change(linkChange(state.alignment, [], [{ source, target, confirmed: true }]));
}

function scheduleLines() {
    if (!frame) frame = requestAnimationFrame(drawLines);
}

function curve(x1, y1, x2, y2) {
    const mid = (x1 + x2) / 2;
    return 'M' + x1 + ' ' + y1 + ' C' + mid + ' ' + y1 + ' ' + mid + ' ' + y2 + ' ' + x2 + ' ' + y2;
}

function createLine(link) {
    const group = svg('g');
    const title = svg('title');
    title.textContent = 'Remove link ' + (link.source + 1) + ' → ' + (link.target + 1);
    group.setAttribute('role', 'button');
    group.setAttribute('aria-label', title.textContent);
    group.setAttribute('tabindex', '0');
    const hit = svg('path');
    hit.classList.add('al-hit');
    group.append(svg('path'), hit, title);
    const remove = () => {
        const current = incident.source.get(link.source)?.get(link.target);
        if (current) change(linkChange(state.alignment, [current], []));
    };
    group.onclick = remove;
    group.onkeydown = e => {
        if (['Enter', ' ', 'Delete'].includes(e.key)) {
            e.preventDefault();
            remove();
        }
    };
    els.alLines.append(group);
    return group;
}

function drawLines() {
    frame = null;
    const rect = els.alLines.getBoundingClientRect();
    if (!rect.width || !state.alignment) return;
    const visible = new Set();
    for (const side of sides) {
        const el = column(side);
        const wasSynced = synced.get(el) === el.scrollTop;
        views[side].paint();
        if (wasSynced) synced.set(el, el.scrollTop);
        for (const i of views[side].rows.keys()) {
            const y = views[side].center(i);
            if (y < 0 || y > rect.height) continue;
            const links = incident[side].get(i);
            if (links) for (const link of links.values()) visible.add(link);
        }
    }
    const stale = new Set(lines.keys());
    for (const link of visible) {
        const key = link.source + ':' + link.target;
        stale.delete(key);
        const group = lines.get(key) || createLine(link);
        lines.set(key, group);
        const active = selected && link[selected.side] === selected.i;
        const style = (link.confirmed ? 'al-ok' : 'al-auto') + (active ? ' al-active' : '');
        if (group.getAttribute('class') !== style) group.setAttribute('class', style);
        const d = curve(0, views.source.center(link.source), rect.width, views.target.center(link.target));
        if (group.firstChild.getAttribute('d') !== d) {
            group.firstChild.setAttribute('d', d);
            group.children[1].setAttribute('d', d);
        }
    }
    for (const key of stale) {
        lines.get(key).remove();
        lines.delete(key);
    }
    if (drag) {
        if (!draft) {
            draft = svg('path');
            draft.classList.add('al-draft');
            els.alLines.append(draft);
        }
        draft.setAttribute('d', curve(drag.side === 'source' ? 0 : rect.width,
            views[drag.side].center(drag.i), drag.x - rect.left, drag.y - rect.top));
    } else if (draft) {
        draft.remove();
        draft = null;
    }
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
    change(segmentChange(state.alignment, side, i, 1, parts));
}

function search() {
    matches = [];
    matchIndex = -1;
    const term = els.alFind.value.trim().toLowerCase();
    for (const side of sides) {
        highlights[side].clear();
        if (!term) continue;
        state.alignment[side].forEach((text, i) => {
            const value = state.alignment.tmx ? plainText(text) : text;
            const match = term && value.toLowerCase().includes(term);
            if (match) highlights[side].add(i);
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
    views[item.side].reveal(item.i);
    els.alMatches.textContent = (matchIndex + 1) + ' / ' + matches.length;
}

function shiftTargets(delta) {
    const start = selected.i;
    const doc = state.alignment;
    const shifted = doc.links.filter(l => l.target >= start)
        .map(l => ({ ...l, source: l.source + delta, confirmed: true }))
        .filter(l => l.source >= 0 && l.source < doc.source.length);
    const occupied = new Set(shifted.map(l => l.source));
    const removed = doc.links.filter(l => l.target >= start || occupied.has(l.source));
    change(linkChange(doc, removed, shifted));
}

function setExpanded(active) {
    const panel = els.tabAlignContent;
    panel.classList.toggle('al-expanded', active);
    els.alFileToggle.setAttribute('aria-expanded', 'false');
    const button = els.alFullscreen;
    button.setAttribute('aria-pressed', String(active));
    button.querySelector('span').textContent = active ? 'Exit full screen' : 'Full screen';
    button.querySelector('path').setAttribute('d', active
        ? 'M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6'
        : 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6');
    scheduleLines();
}

function exitExpanded() {
    if (!els.tabAlignContent.classList.contains('al-expanded')) return;
    setExpanded(false);
    if (document.fullscreenElement === els.tabAlignContent) {
        document.exitFullscreen().catch(() => {});
    }
}

function initFullscreen() {
    const panel = els.tabAlignContent;
    els.alFileToggle.onclick = () => {
        const open = els.alFileToggle.getAttribute('aria-expanded') === 'true';
        els.alFileToggle.setAttribute('aria-expanded', String(!open));
    };
    els.alFullscreen.onclick = async () => {
        if (panel.classList.contains('al-expanded')) return exitExpanded();
        setExpanded(true);
        // The fixed panel remains usable when native fullscreen is unavailable.
        if (document.fullscreenEnabled) {
            try {
                await panel.requestFullscreen();
            } catch {
                return;
            }
        }
    };
    document.addEventListener('fullscreenchange', () => {
        if (document.fullscreenElement !== panel) setExpanded(false);
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !els.alDialog.open) exitExpanded();
    });
    // Back, opening in the reader and Alt+S can hide either container.
    const observer = new MutationObserver(() => {
        if (panel.classList.contains('hidden') || els.alignPreviewSection.classList.contains('hidden')) {
            exitExpanded();
        }
    });
    for (const element of [panel, els.alignPreviewSection]) observer.observe(element, { attributeFilter: ['class'] });
}

export function initBoard() {
    initFullscreen();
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
    for (const side of sides) {
        const here = column(side);
        const other = column(side === 'source' ? 'target' : 'source');
        here.onscroll = () => {
            scheduleLines();
            const previous = synced.get(here);
            synced.delete(here);
            if (!els.alSync.checked || here.scrollTop === previous) return;
            if (!views[side]) return;
            views[side === 'source' ? 'target' : 'source'].syncFrom(views[side]);
            synced.set(other, other.scrollTop);
        };
    }
    new ResizeObserver(scheduleLines).observe(board);
    board.onclick = e => {
        if (!e.target.closest('.al-dot')) choose(segment(e.target));
    };
    board.onkeydown = e => {
        if (e.key === 'Escape') select(null);
        const item = segment(e.target);
        if (!item || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        const last = state.alignment[item.side].length - 1;
        const index = { ArrowUp: item.i - 1, ArrowDown: item.i + 1, Home: 0, End: last }[e.key];
        views[item.side].reveal(Math.min(last, Math.max(0, index))).focus({ preventScroll: true });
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
        const op = history.pop();
        future.push(op);
        apply(op, true);
    };
    els.alRedo.onclick = () => {
        const op = future.pop();
        history.push(op);
        apply(op);
    };
    els.alConfirm.onclick = () => confirmLinks([...incident[selected.side].get(selected.i).values()]);
    els.alUnlink.onclick = () => {
        change(linkChange(state.alignment, incident[selected.side].get(selected.i).values(), []));
    };
    els.alClear.onclick = () => change(linkChange(state.alignment, state.alignment.links, []));
    els.alPending.onclick = () => {
        const { source, target } = state.alignment;
        const length = source.length + target.length;
        const start = selected ? selected.i + (selected.side === 'target' ? source.length : 0) : -1;
        for (let step = 1; step <= length; step++) {
            const pos = (start + step) % length;
            const side = pos < source.length ? 'source' : 'target';
            const i = side === 'source' ? pos : pos - source.length;
            if (incident[side].has(i)) continue;
            select({ side, i });
            views[side].reveal(i).focus({ preventScroll: true });
            break;
        }
    };
    els.alMerge.onclick = () => {
        const { side, i } = selected;
        const doc = state.alignment;
        change(segmentChange(doc, side, i, 2, [doc[side][i] + ' ' + doc[side][i + 1]]));
    };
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
