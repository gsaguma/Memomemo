export function renderStatsTab() {
    return `
        <div class="flex flex-wrap items-center gap-3 mb-4">
            <label for="statsScope" class="text-sm font-semibold">Memory</label>
            <select id="statsScope" class="min-w-0 flex-1 bg-surface text-body rounded-lg border border-default p-2 text-sm"></select>
            <button id="statsLoad" type="button" class="bg-navy hover:bg-navy-dark text-white rounded-lg px-3 py-2 text-sm font-medium">Add memories</button>
        </div>
        <p id="statsMessage" role="status" class="text-sm text-muted mb-2"></p>
        <section class="bg-surface rounded-lg shadow-md border border-default overflow-hidden">
            <h2 class="text-lg font-semibold p-4">Translation Statistics</h2>
            <p id="statsEmpty" class="px-4 pb-4 text-sm text-muted">Add a memory here or open one in Search &amp; View to see statistics and metadata.</p>
            <div id="statsPanel" class="hidden px-4 pb-4">
                <!-- Metric cards row -->
                <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                    <div class="bg-surface rounded-lg p-3">
                        <div class="text-xs text-muted mb-1">Total segments</div>
                        <div id="statTotal" class="text-xl font-semibold text-primary">—</div>
                    </div>
                    <div class="bg-surface rounded-lg p-3">
                        <div class="text-xs text-muted mb-1">Unique segments</div>
                        <div id="statUnique" class="text-xl font-semibold text-primary">—</div>
                        <div id="statDupes" class="text-xs text-faint mt-0.5"></div>
                    </div>
                    <div class="bg-surface rounded-lg p-3">
                        <div class="text-xs text-muted mb-1">Source words</div>
                        <div id="statSrcWords" class="text-xl font-semibold text-primary">—</div>
                        <div id="statSrcAvgWords" class="text-xs text-faint mt-0.5"></div>
                    </div>
                    <div class="bg-surface rounded-lg p-3">
                        <div class="text-xs text-muted mb-1">Target words</div>
                        <div id="statTgtWords" class="text-xl font-semibold text-primary">—</div>
                        <div id="statTgtAvgWords" class="text-xs text-faint mt-0.5"></div>
                    </div>
                </div>
                <!-- Second row -->
                <div class="grid grid-cols-2 md:grid-cols-3 gap-3 mb-5">
                    <div class="bg-surface rounded-lg p-3">
                        <div class="text-xs text-muted mb-1">Empty source</div>
                        <div id="statEmptySrc" class="text-xl font-semibold text-primary">—</div>
                    </div>
                    <div class="bg-surface rounded-lg p-3">
                        <div class="text-xs text-muted mb-1">Empty target</div>
                        <div id="statEmptyTgt" class="text-xl font-semibold text-primary">—</div>
                    </div>
                    <div class="bg-surface rounded-lg p-3">
                        <div class="text-xs text-muted mb-1">Avg src / tgt length</div>
                        <div id="statAvgChars" class="text-xl font-semibold text-primary">—</div>
                        <div class="text-xs text-faint mt-0.5">characters</div>
                    </div>
                </div>
                <!-- Histogram -->
                <div>
                    <div class="text-xs font-medium text-muted mb-2">Source segment length distribution (words)</div>
                    <div id="statHistogram" class="flex items-end gap-1 h-16"></div>
                    <div id="statHistogramLabels" class="flex gap-1 mt-1 text-xs text-faint"></div>
                </div>
            </div>
        </section>
        <section id="statsMetadata" class="hidden bg-surface rounded-lg shadow-md border border-default mt-4 p-4">
            <h2 class="text-lg font-semibold mb-2">Metadata</h2>
            <div id="metadataFiles" class="divide-y divide-default"></div>
        </section>
    `;
}
