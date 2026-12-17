import { state } from './state.js';
import { lsGet, idbSet } from './db.js';
import { parseFileContent } from './parsers.js';
import { importMemory, correctedXml } from './realignTmx.js';
import { generateTMXXML } from './exporter.js';
import { els, showError, formatFileSize, updateResults } from './ui.js';
import { loadSharedFile, savePreferences, debounce } from './shared.js';
import { findAndReplace } from './findReplace.js';
import { renderOverview } from './metaController.js';
import { clearQaState } from './qaController.js';

let appendFiles = false;
let loading = false;

async function readMemory(file) {
    const ext = file.name.toLowerCase().split('.').pop();
    if (!['tmx', 'xliff', 'xlf', 'sdlxliff', 'csv'].includes(ext)) {
        throw new Error('Unsupported file type');
    }
    if (file.size > 20 * 1024 * 1024) throw new Error('File exceeds 20 MB');
    const raw = await file.text();
    if (['tmx', 'xliff', 'xlf', 'sdlxliff'].includes(ext)) {
        const tempDoc = new DOMParser().parseFromString(raw, 'text/xml');
        const pe = tempDoc.querySelector('parsererror');
        if (pe) {
            const errText = pe.textContent.replace(/\s+/g, ' ').trim();
            throw { title: 'XML parse error', detail: errText, hint: 'Check for unclosed tags, invalid characters, or encoding issues.' };
        }
        if (ext === 'tmx' && tempDoc.documentElement.localName !== 'tmx') {
            throw { title: 'Not a valid TMX file', detail: `Root element is <${tempDoc.documentElement.tagName}>, expected <tmx>`, hint: 'Make sure the file is exported from a CAT tool as TMX 1.4.' };
        }
        if (['xliff', 'xlf', 'sdlxliff'].includes(ext) && tempDoc.documentElement.localName !== 'xliff') {
            throw { title: 'Not a valid XLIFF file', detail: `Root element is <${tempDoc.documentElement.tagName}>, expected <xliff>`, hint: 'SDLXLIFF and XLF files must have an <xliff> root element.' };
        }
    }

    if (ext === 'csv') {
        const firstLines = raw.split(/\r?\n/).slice(0, 5);
        const hasDelimiter = firstLines.some(l => l.includes(',') || l.includes(';') || l.includes('\t'));
        if (!hasDelimiter) {
            throw { title: 'CSV format not detected', detail: `First line: ${firstLines[0]?.slice(0, 100)}`, hint: 'The file must use comma (,), semicolon (;), or tab (\\t) as delimiter.' };
        }
    }

    const data = parseFileContent(file.name.toLowerCase(), raw);
    if (!data.units.length) throw new Error('No translation units found');
    return { name: file.name, size: formatFileSize(file.size), data };
}

async function handleFileSelect() {
    const files = Array.from(els.fileInput.files);
    els.fileInput.value = '';
    if (loading || !files.length) return;
    const previous = state.tmxData;
    let existing = [];
    if (appendFiles) {
        existing = previous.memories || [];
        if (previous.units.length) {
            existing = [{ name: els.fileName.textContent, size: els.fileSize.textContent, data: previous }];
        }
    }
    appendFiles = false;
    loading = true;
    els.statsLoad.disabled = true;
    els.statsMessage.textContent = 'Loading memories…';
    els.loadingIndicator.classList.remove('hidden');
    els.fileInput.disabled = els.addMemoryBtn.disabled = els.changeFileBtn.disabled = true;
    const added = [];
    const errors = [];
    try {
        for (const file of files) {
            try {
                added.push(await readMemory(file));
            } catch (error) {
                errors.push(file.name + ' — ' + (error.title || error.message) + ' ' + (error.detail || ''));
            }
        }
        if (previous !== state.tmxData) return;
        if (added.length) showMemories([...existing, ...added]);
        if (errors.length) showError('Could not load some files', errors.join(' • '), 'Check the file format and size (20 MB per file).');
    } finally {
        loading = false;
        els.statsLoad.disabled = false;
        if (!els.tabStatsContent.classList.contains('hidden')) renderOverview();
        els.statsMessage.textContent = errors.join(' • ');
        els.fileInput.disabled = els.addMemoryBtn.disabled = els.changeFileBtn.disabled = false;
        els.loadingIndicator.classList.add('hidden');
    }
}

export function showMemories(memories, persist = true) {
    if (memories.length === 1) {
        const { data, name, size } = memories[0];
        loadSharedFile(data, name, size);
    } else {
        // Keep single-file operations isolated from the read-only search results.
        state.tmxData = { memories, units: [] };
        els.realignReader.classList.toggle('hidden', true);
        state.readerRows = memories.flatMap(({ name, data }) => data.units.map(unit => ({
            source: unit.source, target: unit.target, memoryName: name,
            sourceLang: unit.sourceLang || data.sourceLanguage || '--',
            targetLang: unit.targetLang || data.targetLanguage || '--'
        })));
        if (persist) idbSet('tmxData', state.tmxData);
        els.memoryList.textContent = 'Read-only search. Keep one memory to edit or download it.';
        memories.forEach(({ name, data }, index) => {
            const row = document.createElement('div');
            row.className = 'flex items-center justify-between gap-3 break-all';
            row.textContent = name + ' · ' + data.sourceLanguage + ' → ' + data.targetLanguage + ' · ' + data.units.length + ' units';
            const remove = document.createElement('button');
            remove.className = 'text-primary underline shrink-0';
            remove.textContent = 'Remove';
            remove.setAttribute('aria-label', 'Remove ' + name);
            remove.onclick = () => showMemories(memories.filter((_, i) => i !== index));
            row.appendChild(remove);
            els.memoryList.appendChild(row);
        });
        els.fileName.textContent = memories.length + ' memories';
        els.fileStats.textContent = ' · ' + state.readerRows.length + ' translation units';
        els.fileSize.textContent = '';
        els.sourceLanguage.textContent = [...new Set(state.readerRows.map(u => u.sourceLang))].join(', ');
        els.targetLanguage.textContent = [...new Set(state.readerRows.map(u => u.targetLang))].join(', ');
        for (const el of [els.dropZoneContainer, els.errorMessage, els.downloadUpdatedTmxBtn, els.replacePanel]) el.classList.add('hidden');
        for (const el of [els.memoryList, els.fileInfo, els.searchAndResultsContainer, els.resultsSection]) el.classList.remove('hidden');
    }
    clearQaState();
    performSearch();
}

function performSearch() {
    const units = state.readerRows || state.tmxData.units;
    const rawTerm = els.searchInput.value.trim();
    const isRegex = els.useRegex.checked;

    els.regexError.classList.add('hidden');
    els.regexError.textContent = '';

    if (rawTerm === '') {
        state.filteredUnits = [...units];
        state.currentPage = 1;
        updateResults(state);
        savePreferences();
        return;
    }

    let searchRegex;
    if (isRegex) {
        try {
            searchRegex = new RegExp(rawTerm, 'gi');
        } catch (e) {
            els.regexError.textContent = 'Invalid regex: ' + e.message;
            els.regexError.classList.remove('hidden');
            state.filteredUnits = [];
            state.currentPage = 1;
            updateResults(state);
            return;
        }
    } else {
        const escaped = rawTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        searchRegex = new RegExp(escaped, 'gi');
    }

    state.filteredUnits = units.filter(unit => {
        searchRegex.lastIndex = 0;
        const sourceMatch = searchRegex.test(unit.source);
        searchRegex.lastIndex = 0;
        const targetMatch = searchRegex.test(unit.target);

        if (els.sourceOnly.checked && !els.targetOnly.checked) return sourceMatch;
        if (els.targetOnly.checked && !els.sourceOnly.checked) return targetMatch;
        return sourceMatch || targetMatch;
    });

    state.currentPage = 1;
    updateResults(state);
    savePreferences();
}

function updateSearchFilters(e) {
    const sourceOnly = els.sourceOnly;
    const targetOnly = els.targetOnly;
    if (sourceOnly.checked && targetOnly.checked) {
        if (e.target === sourceOnly) {
            targetOnly.checked = false;
        } else {
            sourceOnly.checked = false;
        }
    }
    performSearch();
}

export function updateSearchScopeUI(scope) {
    const btnBoth = document.getElementById('searchScopeBoth');
    const btnSrc = document.getElementById('searchScopeSource');
    const btnTgt = document.getElementById('searchScopeTarget');

    const activeClasses = ['bg-primary', 'text-white'];
    const inactiveClasses = ['bg-surface-alt', 'hover:bg-surface-hover', 'text-body'];

    [btnBoth, btnSrc, btnTgt].forEach(btn => {
        if (!btn) return;
        activeClasses.forEach(c => btn.classList.remove(c));
        inactiveClasses.forEach(c => btn.classList.add(c));
    });

    let activeBtn;
    if (scope === 'both') {
        activeBtn = btnBoth;
        els.sourceOnly.checked = false;
        els.targetOnly.checked = false;
    } else if (scope === 'source') {
        activeBtn = btnSrc;
        els.sourceOnly.checked = true;
        els.targetOnly.checked = false;
    } else if (scope === 'target') {
        activeBtn = btnTgt;
        els.sourceOnly.checked = false;
        els.targetOnly.checked = true;
    }

    if (activeBtn) {
        inactiveClasses.forEach(c => activeBtn.classList.remove(c));
        activeClasses.forEach(c => activeBtn.classList.add(c));
    }
}

export function initSearchController() {
    els.fileInput.addEventListener('change', handleFileSelect);

    const btnBoth = document.getElementById('searchScopeBoth');
    const btnSrc = document.getElementById('searchScopeSource');
    const btnTgt = document.getElementById('searchScopeTarget');

    if (btnBoth && btnSrc && btnTgt) {
        btnBoth.addEventListener('click', () => { updateSearchScopeUI('both'); performSearch(); });
        btnSrc.addEventListener('click', () => { updateSearchScopeUI('source'); performSearch(); });
        btnTgt.addEventListener('click', () => { updateSearchScopeUI('target'); performSearch(); });
    }

    if (els.downloadUpdatedTmxBtn) {
        els.downloadUpdatedTmxBtn.addEventListener('click', () => {
            if (!state.tmxData.units.length) return;
            let tmxXml;
            try {
                tmxXml = state.tmxData.realigned
                    ? correctedXml(importMemory(state.tmxData, els.fileName.textContent))
                    : generateTMXXML(state.tmxData.units, state.tmxData.metadata);
            } catch (error) {
                showError('Cannot export TMX', error.message, '');
                return;
            }
            const blob = new Blob([tmxXml], { type: 'text/xml;charset=utf-8;' });
            const link = document.createElement('a');
            const originalName = lsGet('fileName') || 'updated_translation_memory.tmx';
            const downloadName = originalName.toLowerCase().endsWith('.tmx') ? originalName : (originalName.split('.')[0] + '.tmx');
            link.href = URL.createObjectURL(blob);
            link.setAttribute('download', downloadName);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(link.href);
        });
    }

    els.searchInput.addEventListener('input', debounce(performSearch, 300));
    els.sourceOnly.addEventListener('change', updateSearchFilters);
    els.targetOnly.addEventListener('change', updateSearchFilters);
    els.useRegex.addEventListener('change', () => {
        els.regexError.classList.add('hidden');
        els.regexError.textContent = '';
        performSearch();
    });

    els.addMemoryBtn.onclick = () => {
        appendFiles = true;
        els.fileInput.click();
    };
    els.fileInput.addEventListener('cancel', () => { appendFiles = false; });
    const dropZone = els.uploadCard;
    if (dropZone) {
        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.classList.add('bg-surface-hover');
        });
        dropZone.addEventListener('dragleave', (e) => {
            e.preventDefault();
            dropZone.classList.remove('bg-surface-hover');
        });
        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('bg-surface-hover');
            if (e.dataTransfer.files.length) {
                appendFiles = true;
                els.fileInput.files = e.dataTransfer.files;
                handleFileSelect();
            }
        });
    }

    const changeFileBtn = document.getElementById('changeFileBtn');
    if (changeFileBtn) {
        changeFileBtn.addEventListener('click', () => {
            appendFiles = false;
            els.fileInput.click();
        });
    }

    const findReplaceBtn = document.getElementById('findReplaceBtn');
    if (findReplaceBtn) {
        findReplaceBtn.addEventListener('click', () => {
            const find = document.getElementById('findReplaceFind').value;
            const replace = document.getElementById('findReplaceReplace').value;
            const regex = document.getElementById('findReplaceRegex').checked;
            findAndReplace(find, replace, regex);
        });
    }
}
