const labels = {
    creationid: 'Author', creationdate: 'Created', creationtool: 'Creation tool',
    creationtoolversion: 'Tool version', datatype: 'Data type', segtype: 'Segment type',
    srclang: 'Declared source', adminlang: 'Administration language',
    changedate: 'Last changed', changeid: 'Changed by', 'o-tmf': 'Original format'
};

function field(list, label, value) {
    if (!value) return;
    const box = document.createElement('div');
    const term = document.createElement('dt');
    term.className = 'text-xs text-muted mb-1';
    term.textContent = label;
    const detail = document.createElement('dd');
    detail.className = 'text-sm font-medium break-words';
    detail.textContent = value;
    box.append(term, detail);
    list.append(box);
}

export function metadataDetails({ name, size, data }, expanded) {
    const details = document.createElement('details');
    details.open = expanded;
    details.className = 'py-3';
    const summary = document.createElement('summary');
    summary.className = 'cursor-pointer font-medium text-primary break-all text-sm';
    summary.textContent = [name, size, data.units.length + ' units'].filter(Boolean).join(' · ');
    const list = document.createElement('dl');
    list.className = 'grid grid-cols-2 md:grid-cols-4 gap-4 mt-4';
    for (const side of ['source', 'target']) {
        const codes = new Set();
        for (const unit of data.units) {
            const lang = unit[side + 'Lang'];
            if (lang) codes.add(lang);
            if (side === 'target') {
                for (const variant of unit.targets || []) if (variant.lang) codes.add(variant.lang);
            }
        }
        field(list, side === 'source' ? 'Source language' : 'Target language',
            [...codes].join(', ') || data[side + 'Language'] || 'Unknown');
    }
    const legacy = !data.fileAttributes && /\.tmx$/i.test(name) && size !== 'Dynamic';
    const attributes = data.fileAttributes ?? (legacy || size === 'Dynamic' ? data.metadata : {});
    for (const [key, raw] of Object.entries(attributes)) {
        if (['source-language', 'target-language', 'xmlns'].includes(key)) continue;
        const value = /date$/.test(key) ? raw.replace(
            /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, '$1-$2-$3 $4:$5:$6 UTC'
        ) : raw;
        field(list, Object.hasOwn(labels, key) ? labels[key] : key, value);
    }
    details.append(summary, list);
    if (legacy) {
        const note = document.createElement('p');
        note.className = 'text-xs text-muted mt-3';
        note.textContent = 'This older session may include default values. Reopen the file to see its original header.';
        details.append(note);
    }
    return details;
}
