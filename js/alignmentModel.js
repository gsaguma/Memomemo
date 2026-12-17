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
export function groupIndices(doc) {
    if (!doc) return [];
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

// Split segments inherit links. Merging retains each distinct connection once.
export function replaceSegments(doc, side, index, count, parts) {
    if (doc.tmx) {
        const origins = doc.tmx[side];
        const rows = [...new Set(origins.slice(index, index + count).flat())];
        origins.splice(index, count, ...parts.map(() => rows));
    }
    doc[side].splice(index, count, ...parts);
    const links = new Map();
    for (const edge of doc.links) {
        const pos = edge[side];
        const affected = pos >= index && pos < index + count;
        const positions = affected ? parts.map((_, i) => index + i)
            : [pos < index ? pos : pos + parts.length - count];
        for (const n of positions) {
            const next = { ...edge, [side]: n, confirmed: !affected && edge.confirmed };
            links.set(next.source + ':' + next.target, next);
        }
    }
    doc.links = [...links.values()];
}
