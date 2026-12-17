// Segment positions belong to independent columns. Only links span the columns.
export function fromPairs(pairs, sourceLang = 'en', targetLang = 'es') {
    const doc = { source: [], target: [], links: [], sourceLang, targetLang };
    for (const pair of pairs) {
        const i = doc.source.length, j = doc.target.length;
        doc.source.push(...(pair.sources || [pair.source].filter(Boolean)));
        doc.target.push(...(pair.targets || [pair.target].filter(Boolean)));
        for (let source = i; source < doc.source.length; source++) {
            for (let target = j; target < doc.target.length; target++) {
                doc.links.push({ source, target, confirmed: false });
            }
        }
    }
    return doc;
}

// Each connected group becomes one bilingual unit, in document order.
function components(doc) {
    const offset = doc.source.length;
    const parent = Array.from({ length: offset + doc.target.length }, (_, i) => i);
    function root(i) {
        while (parent[i] !== i) {
            parent[i] = parent[parent[i]];
            i = parent[i];
        }
        return i;
    }
    for (const link of doc.links) parent[root(link.target + offset)] = root(link.source);
    return { offset, root };
}

export function countGroups(doc) {
    const { root } = components(doc);
    const seen = new Set();
    for (const link of doc.links) seen.add(root(link.source));
    return seen.size;
}

export function groupIndices(doc) {
    if (!doc) return [];
    const { offset, root } = components(doc);
    const groups = new Map();
    for (const side of ['source', 'target']) {
        doc[side].forEach((_, i) => {
            const key = root(side === 'source' ? i : i + offset);
            if (!groups.has(key)) groups.set(key, { source: [], target: [] });
            groups.get(key)[side].push(i);
        });
    }
    return Array.from(groups.values())
        .filter(g => g.source.length && g.target.length);
}

export function exportGroups(doc) {
    return groupIndices(doc).map(group => ({
        source: group.source.map(i => doc.source[i]).join(' '),
        target: group.target.map(i => doc.target[i]).join(' ')
    }));
}

// Store only removed and inserted links. Indices refer to the corresponding
// version of the array, so undo restores the original order as well.
export function linkChange(doc, remove, add) {
    const removed = new Set(remove);
    const before = [];
    doc.links.forEach((link, i) => {
        if (removed.has(link)) before.push({ i, link });
    });
    const start = doc.links.length - before.length;
    return { before, after: add.map((link, i) => ({ i: start + i, link })) };
}

export function segmentChange(doc, side, index, count, parts) {
    const removed = doc.links.filter(l => l[side] >= index && l[side] < index + count);
    const added = new Map();
    for (const link of removed) {
        parts.forEach((_, i) => {
            const next = { ...link, [side]: index + i, confirmed: false };
            added.set(next.source + ':' + next.target, next);
        });
    }
    const origins = doc.tmx?.[side].slice(index, index + count);
    const combined = origins && [...new Set(origins.flat())];
    return {
        ...linkChange(doc, removed, [...added.values()]),
        side, index,
        oldText: doc[side].slice(index, index + count), newText: parts,
        oldOrigins: origins, newOrigins: origins && parts.map(() => combined)
    };
}

export function applyChange(doc, op, reverse = false) {
    const remove = reverse ? op.after : op.before;
    const insert = reverse ? op.before : op.after;
    if (op.confirmOnly) {
        for (const { i, link } of insert) doc.links[i] = link;
        return;
    }
    const { side, index } = op;
    const count = side ? (reverse ? op.newText : op.oldText).length : 0;
    const parts = reverse ? op.oldText : op.newText;
    const delta = side ? parts.length - count : 0;
    if (side) {
        doc[side].splice(index, count, ...parts);
        if (doc.tmx) doc.tmx[side].splice(index, count, ...(reverse ? op.oldOrigins : op.newOrigins));
    }

    if (!delta && remove.length <= 1 && insert.length <= 1) {
        if (remove.length) doc.links.splice(remove[0].i, 1);
        if (insert.length) doc.links.splice(insert[0].i, 0, insert[0].link);
        return;
    }

    // One pass for shifts, splits and bulk changes. Later row numbers are
    // derived from the splice, never copied into the history.
    let r = 0, a = 0;
    const result = [];
    for (let i = 0; i <= doc.links.length; i++) {
        if (remove[r]?.i === i) {
            r++;
            continue;
        }
        while (insert[a]?.i === result.length) result.push(insert[a++].link);
        if (i < doc.links.length) {
            const link = doc.links[i];
            result.push(delta && link[side] >= index + count
                ? { ...link, [side]: link[side] + delta } : link);
        }
    }
    doc.links = result;
}
