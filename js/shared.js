import { state } from './state.js';
import { idbSet, lsSet } from './db.js';
import {
    els, updateResults, updateTabUI
} from './ui.js';
import { renderOverview } from './metaController.js';

export function debounce(func, wait) {
    let timeout;
    return function (...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), wait);
    };
}

export function savePreferences() {
    lsSet('searchQuery', els.searchInput?.value || '');
    lsSet('sourceOnly', els.sourceOnly?.checked || false);
    lsSet('targetOnly', els.targetOnly?.checked || false);
    lsSet('useRegex', els.useRegex?.checked || false);
    lsSet('currentPage', state.currentPage);
    lsSet('mergeSrcLang', els.mergeSrcLang?.value || '');
    lsSet('mergeTgtLang', els.mergeTgtLang?.value || '');
    lsSet('mergeAuthor', els.mergeAuthor?.value || '');
    lsSet('mergeTool', els.mergeTool?.value || '');
    lsSet('mergeRemoveDuplicates', els.mergeRemoveDuplicates?.checked ?? true);
}

export function switchTab(tab) {
    if (tab === 'meta') tab = 'stats'; // Sessions saved before the tabs were combined.
    updateTabUI(tab);
    if (tab === 'stats') renderOverview();
    lsSet('activeTab', tab);
}

export function loadSharedFile(parsedData, fileName, fileSize) {
    state.readerRows = null;
    els.memoryList.replaceChildren();
    els.memoryList.classList.add('hidden');
    els.replacePanel.classList.remove('hidden');
    state.tmxData = parsedData;
    els.realignReader.classList.toggle('hidden', !parsedData.tmxXml);
    state.filteredUnits = [...parsedData.units];
    state.currentPage = 1;

    els.fileText.textContent = 'File loaded!';
    els.fileName.textContent = fileName;
    els.fileSize.textContent = fileSize;

    const dropZone = document.getElementById('dropZoneContainer');
    if (dropZone) dropZone.classList.add('hidden');
    els.fileStats.textContent = ` • ${parsedData.units.length} translation units`;

    els.fileInfo.classList.remove('hidden');
    els.errorMessage.classList.add('hidden');
    els.searchAndResultsContainer.classList.remove('hidden');
    els.resultsSection.classList.remove('hidden');
    els.sourceLanguage.textContent = state.tmxData.sourceLanguage || '--';
    els.targetLanguage.textContent = state.tmxData.targetLanguage || '--';
    if (els.downloadUpdatedTmxBtn) {
        els.downloadUpdatedTmxBtn.classList.remove('hidden');
    }

    updateResults(state);

    idbSet('tmxData', state.tmxData);
    lsSet('fileName', fileName);
    lsSet('fileSize', fileSize);
    savePreferences();
}
