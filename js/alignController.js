import { state } from './state.js';
import { idbDelete } from './db.js';
import { generateTMXXML } from './exporter.js';
import { alignTexts, extractTextFromDocx, extractTextFromPptx } from './aligner.js';
import { els, showSessionBanner } from './ui.js';
import { loadSharedFile, switchTab as sw } from './shared.js';

import { parseTMXContent } from './parsers.js';
import { importMemory, correctedXml, plainText } from './realignTmx.js';
import { fromPairs, exportGroups } from './alignmentModel.js';
import { initBoard, openBoard, clearBoard } from './alignmentBoard.js';

export function restoreAlignment(saved) {
    openBoard(Array.isArray(saved) ? fromPairs(saved) : saved);
}

function showAlignError(title, detail, hint) {
    els.alignError.textContent = [title, detail, hint].join(' ');
    els.alignError.classList.remove('hidden');
}

async function handleAlignFileUpload(file, isSource) {
    try {
        if (file.size > 20 * 1024 * 1024) throw new Error('File exceeds 20 MB.');
        const text = await parseAlignmentFile(file);
        els.alignError.classList.add('hidden');
        if (isSource) {
            els.alignSourceText.value = text;
            els.alignSourceDropZone.classList.add('hidden');
            els.alignSourceFileInfo.classList.remove('hidden');
            els.alignSourceFileName.textContent = file.name;
        } else {
            els.alignTargetText.value = text;
            els.alignTargetDropZone.classList.add('hidden');
            els.alignTargetFileInfo.classList.remove('hidden');
            els.alignTargetFileName.textContent = file.name;
        }
    } catch (err) {
        console.error('Failed to parse alignment file:', err);
        showAlignError('Error loading alignment file', err.message, 'Make sure the file is a supported format: .txt, .csv, .docx, .pptx');
    }
}

async function parseAlignmentFile(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext === 'docx') {
        const buffer = await file.arrayBuffer();
        return await extractTextFromDocx(buffer);
    } else if (ext === 'pptx') {
        const buffer = await file.arrayBuffer();
        return await extractTextFromPptx(buffer);
    } else {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = (err) => reject(err);
            reader.readAsText(file);
        });
    }
}

export function resetAlignment() {
    clearBoard();
    els.alignError.classList.add('hidden');
    idbDelete('alignedPairs');

    if (els.alignSourceFileInput) els.alignSourceFileInput.value = '';
    if (els.alignSourceFileName) els.alignSourceFileName.textContent = '';
    if (els.alignSourceFileInfo) els.alignSourceFileInfo.classList.add('hidden');
    if (els.alignSourceDropZone) els.alignSourceDropZone.classList.remove('hidden');
    if (els.alignSourceText) els.alignSourceText.value = '';

    if (els.alignTargetFileInput) els.alignTargetFileInput.value = '';
    if (els.alignTargetFileName) els.alignTargetFileName.textContent = '';
    if (els.alignTargetFileInfo) els.alignTargetFileInfo.classList.add('hidden');
    if (els.alignTargetDropZone) els.alignTargetDropZone.classList.remove('hidden');
    if (els.alignTargetText) els.alignTargetText.value = '';

    if (els.alignPreviewSection) els.alignPreviewSection.classList.add('hidden');
    if (els.alignInputSection) els.alignInputSection.classList.remove('hidden');
}

function mode(tmx) {
    els.alignDocsMode.setAttribute('aria-pressed', String(!tmx));
    els.alignTmxMode.setAttribute('aria-pressed', String(tmx));
    els.alignDocsPanel.classList.toggle('hidden', tmx);
    els.alignTmxPanel.classList.toggle('hidden', !tmx);
    els.alignError.classList.add('hidden');
}

function startMemory(data, name) {
    const doc = importMemory(data, name);
    if (state.alignment && !confirm('Replace your current alignment? Export any changes you want to keep first.')) return;
    openBoard(doc);
    sw('align');
}

async function loadMemory(file) {
    if (!file) return;
    try {
        if (!/\.tmx$/i.test(file.name)) throw new Error('Choose a .tmx file.');
        if (file.size > 20 * 1024 * 1024) throw new Error('File exceeds 20 MB.');
        startMemory(parseTMXContent(await file.text()), file.name);
    } catch (error) {
        showAlignError('Could not open TMX.', error.message, '');
    }
}

function correctedName() {
    return state.alignment.tmx.name.replace(/\.tmx$/i, '') + '_realigned.tmx';
}

function confirmLinkedOnly() {
    const doc = state.alignment;
    const pending = doc.source.length + doc.target.length
        - new Set(doc.links.map(l => l.source)).size - new Set(doc.links.map(l => l.target)).size;
    return !pending || confirm(pending + ' unlinked segments will be excluded. Continue with linked groups only?');
}

function prepareCopy() {
    const doc = state.alignment;
    if (!confirmLinkedOnly()) return;
    try {
        return correctedXml(doc);
    } catch (error) {
        showAlignError('Cannot export TMX.', error.message, '');
        els.alignError.scrollIntoView({ block: 'nearest' });
    }
}

export function initAlignController() {
    els.alignDocsMode.onclick = () => mode(false);
    els.alignTmxMode.onclick = () => mode(true);
    els.alignTmxFile.onchange = e => {
        loadMemory(e.target.files[0]);
        e.target.value = '';
    };
    els.tmxDrop.ondragover = e => e.preventDefault();
    els.tmxDrop.ondrop = e => {
        e.preventDefault();
        loadMemory(e.dataTransfer.files[0]);
    };
    els.realignReader.onclick = () => {
        try {
            startMemory(state.tmxData, els.fileName.textContent);
        } catch (error) {
            sw('align');
            mode(true);
            showAlignError('Could not open TMX.', error.message, '');
        }
    };
    initBoard();
    if (els.tabAlignBtn) {
        els.tabAlignBtn.addEventListener('click', () => sw('align'));
    }

    if (els.alignSourceDropZone) {
        els.alignSourceDropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            els.alignSourceDropZone.classList.add('bg-surface-alt');
        });
        els.alignSourceDropZone.addEventListener('dragleave', (e) => {
            e.preventDefault();
            els.alignSourceDropZone.classList.remove('bg-surface-alt');
        });
        els.alignSourceDropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            els.alignSourceDropZone.classList.remove('bg-surface-alt');
            if (e.dataTransfer.files.length) {
                handleAlignFileUpload(e.dataTransfer.files[0], true);
            }
        });
    }

    if (els.alignSourceFileInput) {
        els.alignSourceFileInput.addEventListener('change', (e) => {
            if (e.target.files.length) {
                handleAlignFileUpload(e.target.files[0], true);
            }
        });
    }

    if (els.changeAlignSourceBtn) {
        els.changeAlignSourceBtn.addEventListener('click', () => {
            els.alignSourceFileInput.value = '';
            els.alignSourceFileName.textContent = '';
            els.alignSourceFileInfo.classList.add('hidden');
            els.alignSourceDropZone.classList.remove('hidden');
            els.alignSourceText.value = '';
        });
    }

    if (els.alignTargetDropZone) {
        els.alignTargetDropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            els.alignTargetDropZone.classList.add('bg-surface-alt');
        });
        els.alignTargetDropZone.addEventListener('dragleave', (e) => {
            e.preventDefault();
            els.alignTargetDropZone.classList.remove('bg-surface-alt');
        });
        els.alignTargetDropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            els.alignTargetDropZone.classList.remove('bg-surface-alt');
            if (e.dataTransfer.files.length) {
                handleAlignFileUpload(e.dataTransfer.files[0], false);
            }
        });
    }

    if (els.alignTargetFileInput) {
        els.alignTargetFileInput.addEventListener('change', (e) => {
            if (e.target.files.length) {
                handleAlignFileUpload(e.target.files[0], false);
            }
        });
    }

    if (els.changeAlignTargetBtn) {
        els.changeAlignTargetBtn.addEventListener('click', () => {
            els.alignTargetFileInput.value = '';
            els.alignTargetFileName.textContent = '';
            els.alignTargetFileInfo.classList.add('hidden');
            els.alignTargetDropZone.classList.remove('hidden');
            els.alignTargetText.value = '';
        });
    }

    if (els.startAlignBtn) {
        els.startAlignBtn.addEventListener('click', () => {
            const srcText = els.alignSourceText.value;
            const tgtText = els.alignTargetText.value;

            if (!srcText.trim() || !tgtText.trim()) {
                showAlignError('Missing text', 'Please enter text or upload files for both source and target languages.', 'Both source and target inputs must be non-empty.');
                return;
            }

            if (state.alignment && !confirm('Replace your existing alignment and its links?')) return;
            const originalHTML = els.startAlignBtn.innerHTML;
            els.startAlignBtn.innerHTML = '<svg class="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg> Aligning...';
            els.startAlignBtn.disabled = true;
            els.alignError.classList.add('hidden');

            requestAnimationFrame(() => {
                const srcLocale = els.alignSourceLang?.value || undefined;
                const tgtLocale = els.alignTargetLang?.value || undefined;
                try {
                    openBoard(fromPairs(alignTexts(srcText, tgtText, srcLocale, tgtLocale), srcLocale, tgtLocale));
                } catch (error) {
                    showAlignError('Alignment failed', error.message, 'Try shorter texts.');
                } finally {
                    els.startAlignBtn.innerHTML = originalHTML;
                    els.startAlignBtn.disabled = false;
                }
            });
        });
    }

    if (els.alignOpenInAppBtn) {
        els.alignOpenInAppBtn.addEventListener('click', () => {
            const validPairs = exportGroups(state.alignment);
            if (!validPairs.length) return;

            if (state.alignment.tmx) {
                const xml = prepareCopy();
                if (!xml) return;
                if ((state.tmxData.memories || state.tmxData.units.length) &&
                    !confirm('Replace the memories currently open in Search & View with this corrected copy?')) return;
                const data = parseTMXContent(xml);
                data.realigned = true;
                loadSharedFile(data, correctedName(), 'Dynamic');
                sw('search');
                return;
            }
            const srcLang = state.alignment.sourceLang;
            const tgtLang = state.alignment.targetLang;

            const alignedData = {
                units: validPairs.map(p => ({
                    source: p.source,
                    target: p.target
                })),
                sourceLanguage: srcLang,
                targetLanguage: tgtLang,
                metadata: {
                    creationid: 'MemoMemo Align',
                    creationtool: 'MemoMemo',
                    creationtoolversion: '1.0',
                    creationdate: new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z',
                    srclang: srcLang,
                    adminlang: tgtLang,
                    datatype: 'plaintext',
                    segtype: 'sentence'
                }
            };

            loadSharedFile(alignedData, 'aligned_translations.tmx', 'Dynamic');
            sw('search');
            showSessionBanner('✓ Alignments loaded into MemoMemo successfully.', true);
        });
    }

    if (els.alignDownloadBtn) {
        els.alignDownloadBtn.addEventListener('click', () => {
            const validPairs = exportGroups(state.alignment);
            if (!validPairs.length) return;

            const format = els.alignExportFormat?.value || 'tmx';
            if (state.alignment.tmx && format !== 'tmx') {
                if (!confirmLinkedOnly()) return;
                for (const pair of validPairs) {
                    pair.source = plainText(pair.source);
                    pair.target = plainText(pair.target);
                }
            }
            let fileContent = "";
            let mimeType = "text/plain;charset=utf-8;";
            let fileExtension = "txt";

            if (state.alignment.tmx && format === 'tmx') {
                fileContent = prepareCopy();
                if (!fileContent) return;
                mimeType = 'text/xml;charset=utf-8;';
                fileExtension = 'tmx';
            } else if (format === 'tmx') {
                fileContent = generateTMXXML(
                    validPairs.map(p => ({ source: p.source, target: p.target })),
                    {
                        creationid: 'MemoMemo Align',
                        creationtool: 'MemoMemo',
                        creationtoolversion: '1.0',
                        creationdate: new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z',
                        srclang: state.alignment.sourceLang,
                        adminlang: state.alignment.targetLang,
                        datatype: 'plaintext',
                        segtype: 'sentence'
                    }
                );
                mimeType = "text/xml;charset=utf-8;";
                fileExtension = "tmx";
            } else if (format === 'txt') {
                fileContent = validPairs.map(p => `${p.source}\t${p.target}`).join('\n');
                mimeType = "text/plain;charset=utf-8;";
                fileExtension = "txt";
            } else if (format === 'csv') {
                const sanitizeCSV = (v) => {
                    const escaped = v.replace(/"/g, '""');
                    if (/^[=+\-@]/.test(escaped)) return "'" + escaped;
                    return escaped;
                };
                const header = '"Source","Target"\n';
                const rows = validPairs.map(p => {
                    const srcEscaped = sanitizeCSV(p.source);
                    const tgtEscaped = sanitizeCSV(p.target);
                    return `"${srcEscaped}","${tgtEscaped}"`;
                }).join('\n');
                fileContent = header + rows;
                mimeType = "text/csv;charset=utf-8;";
                fileExtension = "csv";
            }

            const blob = new Blob([fileContent], { type: mimeType });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.setAttribute('download', state.alignment.tmx && format === 'tmx' ? correctedName() : `aligned_translation_memory.${fileExtension}`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(link.href);
        });
    }

    if (els.alignBackBtn) {
        els.alignBackBtn.addEventListener('click', () => {
            mode(Boolean(state.alignment?.tmx));
            if (els.alignPreviewSection) els.alignPreviewSection.classList.add('hidden');
            if (els.alignInputSection) els.alignInputSection.classList.remove('hidden');
        });
    }

    const triggerClearAlignment = () => {
        if (confirm('Are you sure you want to clear the current alignment and all loaded texts to start a new one?')) {
            resetAlignment();
        }
    };

    if (els.alignClearBtn) {
        els.alignClearBtn.addEventListener('click', triggerClearAlignment);
    }
    if (els.alignClearInputsBtn) {
        els.alignClearInputsBtn.addEventListener('click', triggerClearAlignment);
    }
}
