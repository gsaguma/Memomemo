import { groupIndices } from './alignmentModel.js';

const variants = tu => Array.from(tu.children).filter(n => n.localName === 'tuv');
const language = node => node.getAttribute('xml:lang') || node.getAttribute('lang');
const segment = node => Array.from(node.children).find(n => n.localName === 'seg');
const marker = /⟦(\d+):([ST]):(\d+)⟧/g;

function readXml(xml) {
    const tree = new DOMParser().parseFromString(xml, 'application/xml');
    if (tree.documentElement.localName !== 'tmx' || tree.querySelector('parsererror')) {
        throw new Error('Choose a valid TMX document.');
    }
    return { tree, rows: [...tree.getElementsByTagName('tu')] };
}

function variant(tu, lang) {
    const matches = variants(tu).filter(v => language(v) === lang);
    if (!lang || matches.length !== 1 || !segment(matches[0])) {
        throw new Error('Each segment needs a unique language code in its unit.');
    }
    return matches[0];
}

function encoded(seg, row, side) {
    return [...seg.childNodes].map((node, i) => {
        if (node.nodeType === 3 || node.nodeType === 4) return node.data;
        return '⟦' + (row + 1) + ':' + side[0].toUpperCase() + ':' + i + '⟧';
    }).join('');
}

export function plainText(text) {
    return text.replace(marker, '');
}

export function validTags(before, parts) {
    const tags = text => (text.match(marker) || []).join('');
    return tags(before) === tags(parts.join(' '));
}

export function importMemory(data, name) {
    const { rows } = readXml(data.tmxXml);
    if (!data.units.length) throw new Error('No bilingual units found.');
    const tmx = { xml: data.tmxXml, name, source: [], target: [], languages: {} };
    const doc = { tmx, source: [], target: [], links: [] };
    // Keep untouched monolingual units, but respect bilingual deletions made in QA.
    const active = new Set(data.units.map(unit => unit.tmxRow));
    tmx.deleted = [];
    rows.forEach((tu, i) => {
        if (!active.has(i) && variants(tu).filter(segment).length >= 2) tmx.deleted.push(i);
    });
    for (const [i, unit] of data.units.entries()) {
        const row = unit.tmxRow;
        tmx.languages[row] = {};
        for (const side of ['source', 'target']) {
            const lang = unit[side + 'Lang'];
            const seg = segment(variant(rows[row], lang));
            if (seg.textContent.match(marker)) throw new Error('Text contains reserved tag markers.');
            const changed = unit[side] !== seg.textContent.trim();
            if (changed && seg.children.length) {
                throw new Error('A tagged segment was edited in the reader. Import the original TMX in Realign TMX to preserve its tags.');
            }
            doc[side].push(changed ? unit[side] : encoded(seg, row, side));
            tmx[side].push([row]);
            tmx.languages[row][side] = lang;
        }
        doc.links.push({ source: i, target: i, confirmed: false });
    }
    for (const side of ['source', 'target']) {
        doc[side + 'Lang'] = [...new Set(data.units.map(u => u[side + 'Lang']))].join(', ');
    }
    return doc;
}

function copyProperties(from, to) {
    const before = [...to.children].find(n => ['seg', 'tuv'].includes(n.localName));
    for (const child of from.children) {
        if (['prop', 'note'].includes(child.localName)) to.insertBefore(child.cloneNode(true), before);
    }
}

function fillSegment(dest, text, rows, tmx, side) {
    dest.replaceChildren();
    let cursor = 0;
    for (const match of text.matchAll(marker)) {
        const row = Number(match[1]) - 1;
        const original = segment(variant(rows[row], tmx.languages[row][side]));
        dest.append(text.slice(cursor, match.index), original.childNodes[Number(match[3])].cloneNode(true));
        cursor = match.index + match[0].length;
    }
    dest.append(text.slice(cursor));
    // Joining units may bring two tag pairs with the same local identifier.
    const assigned = new Set();
    const open = new Map();
    let nextId = 1;
    for (const node of dest.children) {
        const id = node.getAttribute('i');
        if (node.localName === 'bpt') {
            if (open.has(id)) throw new Error('Overlapping tag IDs. Review the joined segments.');
            let unique = id;
            while (assigned.has(unique)) unique = String(nextId++);
            assigned.add(unique);
            open.set(id, unique);
            if (id !== unique) node.setAttribute('i', unique);
        } else if (node.localName === 'ept') {
            if (!open.has(id)) throw new Error('Reconnect the split tag pair before exporting.');
            if (id !== open.get(id)) node.setAttribute('i', open.get(id));
            open.delete(id);
        }
    }
    if (open.size) throw new Error('Reconnect the split tag pair before exporting.');
}

// Reuse original TU and TUV nodes, including their attributes, notes and inline markup.
export function correctedXml(doc) {
    const { tmx } = doc;
    const { tree, rows } = readXml(tmx.xml);
    const used = new Set();
    for (const group of groupIndices(doc)) {
        const base = tmx.source[group.source[0]][0];
        const tu = rows[base].cloneNode(true);
        if (used.has(base)) tu.removeAttribute('tuid');
        used.add(base);
        const replacements = {};
        for (const side of ['source', 'target']) {
            const origins = [...new Set(group[side].flatMap(i => tmx[side][i]))];
            const lang = tmx.languages[origins[0]][side];
            if (origins.some(row => tmx.languages[row][side] !== lang)) {
                throw new Error('Separate links with different language variants before exporting one group.');
            }
            const original = variant(rows[origins[0]], lang);
            const node = original.cloneNode(true);
            for (const row of origins.slice(1)) {
                copyProperties(variant(rows[row], lang), node);
                if (side === 'source') {
                    copyProperties(rows[row], tu);
                    if (variants(rows[row]).length > 2 || variants(rows[base]).length > 2) {
                        throw new Error('Keep multilingual source units separate to preserve extra languages.');
                    }
                }
            }
            const text = group[side].map(i => doc[side][i]).join(' ');
            if (text !== encoded(segment(original), origins[0], side)) {
                fillSegment(segment(node), text, rows, tmx, side);
            }
            replacements[side] = node;
        }
        const source = variant(tu, tmx.languages[base].source);
        const target = variant(tu, tmx.languages[base].target);
        if (variants(tu).some(v => v !== target && language(v) === language(replacements.target))) {
            throw new Error('This link would duplicate a language in one unit.');
        }
        source.replaceWith(replacements.source);
        target.replaceWith(replacements.target);
        rows[base].before(tu);
    }
    for (const row of Object.keys(tmx.languages)) rows[row].remove();
    for (const row of tmx.deleted || []) rows[row].remove();
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(tree);
}
