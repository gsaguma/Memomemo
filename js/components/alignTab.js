export function renderAlignTab() {
    return `
        <!-- Section 1: Inputs (Initial State - occupies full width) -->
        <p id="alignError" role="alert" class="hidden text-sm text-red-700 dark:text-red-300 mb-3"></p>
        <div id="alignInputSection" class="flex flex-col gap-4">
            <div class="al-tools" role="group" aria-label="Alignment mode">
                <button id="alignDocsMode" aria-pressed="true">Align Documents</button>
                <button id="alignTmxMode" aria-pressed="false">Realign TMX</button>
            </div>
            <div id="alignTmxPanel" class="hidden bg-surface p-5 rounded-lg border border-default shadow-sm">
                <h2 class="font-semibold text-lg">Repair an existing memory</h2>
                <p class="text-sm text-muted my-2">Start with the original links. Your edits are saved locally and exported as a separate copy.</p>
                <label id="tmxDrop" class="block cursor-pointer border-2 border-dashed border-primary rounded-lg text-center py-8 hover:bg-surface-hover">
                    <span class="block text-primary font-semibold">Choose or drop a TMX file</span>
                    <span class="text-xs text-muted">Up to 20 MB</span>
                    <input id="alignTmxFile" type="file" accept=".tmx" class="sr-only">
                </label>
            </div>
            <div id="alignDocsPanel" class="flex flex-col gap-4">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                <!-- Source Uploader Card -->
                <div class="bg-surface rounded-lg p-4 shadow-md border border-default flex flex-col gap-3">
                    <h2 class="text-lg font-semibold text-body">1. Source Text (Origen)</h2>
                    <label for="alignSourceFileInput" id="alignSourceDropZone" class="block cursor-pointer">
                        <div class="border-2 border-dashed border-default rounded-lg p-3 text-center hover:bg-surface-alt transition flex items-center justify-center gap-3 md:flex-col md:gap-0 md:p-4">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-primary flex-shrink-0 md:mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                            </svg>
                            <div>
                                <span class="text-sm font-semibold text-primary">Upload Source File</span>
                                <p class="text-xs text-muted mt-0.5">.txt, .csv, .docx, .pptx</p>
                            </div>
                        </div>
                        <input type="file" id="alignSourceFileInput" accept=".txt,.csv,.docx,.pptx" class="hidden" />
                    </label>
                    <div id="alignSourceFileInfo" class="hidden flex items-center justify-between bg-surface-alt p-3 rounded border border-default text-sm flex-wrap gap-2">
                        <div class="flex items-center gap-2 truncate">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-primary flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            <span id="alignSourceFileName" class="font-medium truncate text-body max-w-[200px]"></span>
                        </div>
                        <button type="button" id="changeAlignSourceBtn" class="text-xs font-semibold text-white bg-navy hover:bg-navy-dark rounded px-2 py-1 focus:outline-none min-h-[44px] md:min-h-0">Change file</button>
                    </div>
                    <div class="text-center text-xs text-faint font-semibold my-1">&mdash; OR PASTE TEXT &mdash;</div>
                    <textarea id="alignSourceText" placeholder="Paste source sentences here..." class="w-full flex-grow p-3 text-sm border border-default rounded bg-surface focus:outline-none focus:ring-1 focus:ring-primary resize-y" rows="6"></textarea>
                </div>

                <!-- Target Uploader Card -->
                <div class="bg-surface rounded-lg p-4 shadow-md border border-default flex flex-col gap-3">
                    <h2 class="text-lg font-semibold text-body">2. Target Text (Meta)</h2>
                    <label for="alignTargetFileInput" id="alignTargetDropZone" class="block cursor-pointer">
                        <div class="border-2 border-dashed border-default rounded-lg p-3 text-center hover:bg-surface-alt transition flex items-center justify-center gap-3 md:flex-col md:gap-0 md:p-4">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-primary flex-shrink-0 md:mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                            </svg>
                            <div>
                                <span class="text-sm font-semibold text-primary">Upload Target File</span>
                                <p class="text-xs text-muted mt-0.5">.txt, .csv, .docx, .pptx</p>
                            </div>
                        </div>
                        <input type="file" id="alignTargetFileInput" accept=".txt,.csv,.docx,.pptx" class="hidden" />
                    </label>
                    <div id="alignTargetFileInfo" class="hidden flex items-center justify-between bg-surface-alt p-3 rounded border border-default text-sm flex-wrap gap-2">
                        <div class="flex items-center gap-2 truncate">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-primary flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            <span id="alignTargetFileName" class="font-medium truncate text-body max-w-[200px]"></span>
                        </div>
                        <button type="button" id="changeAlignTargetBtn" class="text-xs font-semibold text-white bg-navy hover:bg-navy-dark rounded px-2 py-1 focus:outline-none min-h-[44px] md:min-h-0">Change file</button>
                    </div>
                    <div class="text-center text-xs text-faint font-semibold my-1">&mdash; OR PASTE TEXT &mdash;</div>
                    <textarea id="alignTargetText" placeholder="Paste target sentences here..." class="w-full flex-grow p-3 text-sm border border-default rounded bg-surface focus:outline-none focus:ring-1 focus:ring-primary resize-y" rows="6"></textarea>
                </div>
            </div>

            <div class="grid grid-cols-2 gap-4">
                <div>
                    <label for="alignSourceLang" class="text-xs text-muted block mb-1">Source Language</label>
                    <select id="alignSourceLang" class="w-full text-sm border border-default rounded bg-surface p-2 focus:outline-none focus:ring-1 focus:ring-primary">
                        <option value="en">English</option>
                        <option value="es">Spanish</option>
                        <option value="fr">French</option>
                        <option value="de">German</option>
                        <option value="it">Italian</option>
                        <option value="pt">Portuguese</option>
                        <option value="nl">Dutch</option>
                        <option value="ja">Japanese</option>
                        <option value="zh">Chinese</option>
                        <option value="ru">Russian</option>
                    </select>
                </div>
                <div>
                    <label for="alignTargetLang" class="text-xs text-muted block mb-1">Target Language</label>
                    <select id="alignTargetLang" class="w-full text-sm border border-default rounded bg-surface p-2 focus:outline-none focus:ring-1 focus:ring-primary">
                        <option value="es">Spanish</option>
                        <option value="en">English</option>
                        <option value="fr">French</option>
                        <option value="de">German</option>
                        <option value="it">Italian</option>
                        <option value="pt">Portuguese</option>
                        <option value="nl">Dutch</option>
                        <option value="ja">Japanese</option>
                        <option value="zh">Chinese</option>
                        <option value="ru">Russian</option>
                    </select>
                </div>
            </div>
            <div class="flex gap-3">
                <button id="alignClearInputsBtn" type="button" class="flex-1 md:w-1/3 md:flex-none bg-surface-alt hover:bg-surface-hover text-body font-medium py-3 px-4 rounded shadow transition text-sm flex items-center justify-center gap-2 border border-default focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 min-h-[48px]">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                    Clear All
                </button>
                <button id="startAlignBtn" class="flex-[2] md:flex-none md:w-2/3 bg-primary hover:bg-opacity-90 text-white font-medium py-3 px-4 rounded shadow transition text-sm flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1 min-h-[48px]">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                    Start Alignment
                </button>
            </div>
            </div>
        </div>

        <button id="alignResume" class="hidden text-primary underline my-3">Resume current alignment</button>
        <!-- Section 2: Preview Grid (Full Width, hidden initially) -->
        <div id="alignPreviewSection" class="hidden bg-surface rounded-lg p-3 shadow-md border border-default flex flex-col gap-2">
            <div class="al-topbar">
                <h2 class="text-lg font-semibold flex items-center gap-2">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
                    </svg>
                    <span id="alignTitle" class="truncate">Visual alignment</span>
                </h2>
                <button type="button" id="alFileToggle" aria-controls="alFileActions" aria-expanded="false" class="text-sm font-medium text-primary rounded hover:bg-surface-hover px-2 py-1">File ▾</button>
                <button id="alFullscreen" type="button" aria-pressed="false" class="flex items-center gap-1 text-sm font-medium text-primary rounded hover:bg-surface-hover px-2 py-1">
                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/>
                    </svg>
                    <span>Full screen</span>
                </button>
                <div id="alFileActions" class="al-actions">
                    <button id="alignBackBtn" class="min-h-[40px] bg-surface-alt hover:bg-surface-hover text-body font-medium py-1.5 px-3 rounded shadow transition text-xs flex items-center gap-1 border border-default focus:outline-none focus:ring-2 focus:ring-primary">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                        </svg>
                        Back to Settings
                    </button>
                    <button id="alignClearBtn" class="min-h-[40px] bg-red-50 hover:bg-red-100 text-red-700 font-medium py-1.5 px-3 rounded shadow transition text-xs flex items-center gap-1 border border-red-200 focus:outline-none focus:ring-2 focus:ring-red-500">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                        Clear Alignment
                    </button>
                    <button id="alignOpenInAppBtn" class="min-h-[40px] bg-green-600 hover:bg-green-700 text-white font-medium py-1.5 px-3 rounded shadow transition text-xs flex items-center gap-1 focus:outline-none focus:ring-2 focus:ring-green-600">
                        Open in MemoMemo
                    </button>
                    <div class="flex items-center gap-1 bg-surface border border-default rounded shadow p-1 min-h-[40px]">
                        <select id="alignExportFormat" class="text-xs text-body bg-transparent focus:outline-none py-0.5 px-1 border-0">
                            <option value="tmx">TMX (.tmx)</option>
                            <option value="txt">Tabbed TXT (.txt)</option>
                            <option value="csv">CSV (.csv)</option>
                        </select>
                        <button id="alignDownloadBtn" class="bg-primary hover:bg-opacity-90 text-white font-medium py-1 px-2.5 rounded text-xs flex items-center gap-1 transition focus:outline-none focus:ring-2 focus:ring-primary">
                            Export
                        </button>
                    </div>
                </div>
            </div>

            <p class="al-help text-xs text-muted">Drag between dots or select two opposite segments to link them. Click a line to remove it. Only linked groups are exported.</p>
            <div class="al-tools al-edit-tools">
                <button id="alUndo">↶ Undo</button>
                <button id="alRedo">↷ Redo</button>
                <button id="alConfirm">Confirm links</button>
                <button id="alUnlink">Unlink</button>
                <button id="alEdit">Edit / split</button>
                <button id="alMerge">Merge with next</button>
                <button id="alUp" title="Move target links up from the selected translation">↑ Shift up</button>
                <button id="alDown" title="Move target links down from the selected translation">↓ Shift down</button>
                <button id="alPending">Next pending</button>
                <button id="alClear">Remove all links</button>
            </div>
            <div class="al-tools al-search items-center">
                <input id="alFind" type="search" placeholder="Find in both columns" aria-label="Find in both columns" class="min-w-0 flex-1 bg-surface rounded border border-default p-2 text-sm">
                <button id="alPrev" aria-label="Previous match">↑</button>
                <button id="alNext" aria-label="Next match">↓</button>
                <span id="alMatches" role="status" class="text-xs text-muted"></span>
                <label class="flex gap-1 items-center text-xs"><input type="checkbox" id="alSync"> Scroll together</label>
                <span id="alLegend" class="al-auto text-xs">┄ Automatic</span>
                <span class="al-ok text-xs">━ Confirmed</span>
                <span class="al-wait text-xs">○ Pending</span>
                <strong id="alSummary" class="ml-auto text-xs"></strong>
            </div>
            <div class="al-head text-sm font-semibold"><span id="alLeft"></span><span id="alRight"></span></div>
            <div id="alBoard">
                <div id="alSource" class="al-column custom-scrollbar"></div>
                <svg id="alLines" aria-label="Alignment connections"></svg>
                <div id="alTarget" class="al-column custom-scrollbar"></div>
            </div>
            <p id="alStatus" role="status" class="text-xs text-muted"></p>
            <dialog id="alDialog" class="bg-surface text-body rounded-lg p-5 m-auto shadow-xl">
                <label for="alText" class="font-semibold">Edit segment</label>
                <p id="alTagHint" class="hidden text-sm my-2">Keep the numbered inline tags in order. Split outside tag pairs.</p>
                <textarea id="alText" rows="5" class="block w-full my-3 p-3 border border-default rounded bg-surface-alt"></textarea>
                <p class="text-sm text-muted mb-4">To split, place the cursor between two words. Both parts keep the original links.</p>
                <div class="al-tools">
                    <button id="alCancel">Cancel</button>
                    <button id="alSplit">Split at cursor</button>
                    <button id="alSave">Save</button>
                </div>
            </dialog>
        </div>
    `;
}
