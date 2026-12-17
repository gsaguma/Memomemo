import { state } from './state.js';
import { els, renderStats } from './ui.js';
import { metadataDetails } from './components/metaTab.js';

export function renderOverview(scope = '') {
    const data = state.tmxData;
    const files = data.memories || (data.units.length ? [{
        name: els.fileName.textContent, size: els.fileSize.textContent, data
    }] : []);
    const select = els.statsScope;
    select.replaceChildren();
    if (!files.length) select.add(new Option('No memories loaded', ''));
    if (files.length > 1) select.add(new Option('All memories (' + files.length + ')', ''));
    files.forEach((file, i) => select.add(new Option(file.name, String(i))));
    select.disabled = files.length < 2;
    select.value = files.length === 1 ? '0' : scope;
    const selected = files[select.value];
    const visible = selected ? [selected] : files;
    renderStats(selected ? selected.data.units : state.readerRows || []);
    els.statsMetadata.classList.toggle('hidden', !files.length);
    els.metadataFiles.replaceChildren(...visible.map(file => metadataDetails(file, visible.length === 1)));
    els.statsMessage.textContent = '';
}
