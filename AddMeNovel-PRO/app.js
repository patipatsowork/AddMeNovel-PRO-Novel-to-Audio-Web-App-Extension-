/* ==========================================================================
   AddMeNovel PRO - Streamlined Long-Form Audio Converter Logic
   ========================================================================== */

// --- Server Base URL (works for both file:// and http:// access) ---
const API_BASE = window.location.protocol === 'file:' ? 'http://localhost:8888' : '';

// --- Application State ---
const state = {
    glossary: JSON.parse(localStorage.getItem('addmenovel_glossary') || localStorage.getItem('n2a_glossary') || '[]'),
    settings: JSON.parse(localStorage.getItem('addmenovel_settings') || localStorage.getItem('n2a_settings') || '{"engine":"free","geminiKey":""}'),
    isProcessing: false,
    finalAudioBlob: null,
    finalAudioUrl: null
};

// --- DOM Elements ---
const elements = {
    dropZone: document.getElementById('dropZone'),
    fileInput: document.getElementById('fileInput'),
    rawTextInput: document.getElementById('rawTextInput'),
    charCounter: document.getElementById('charCounter'),
    sourceLang: document.getElementById('sourceLang'),
    targetLang: document.getElementById('targetLang'),
    ttsVoice: document.getElementById('ttsVoice'),
    ttsSpeed: document.getElementById('ttsSpeed'),
    speedVal: document.getElementById('speedVal'),
    btnProcessBatch: document.getElementById('btnProcessBatch'),
    
    statStatusBadge: document.getElementById('statStatusBadge'),
    batchProgressCard: document.getElementById('batchProgressCard'),
    progressStatusText: document.getElementById('progressStatusText'),
    progressPercentText: document.getElementById('progressPercentText'),
    progressBarFill: document.getElementById('progressBarFill'),
    outputResultBox: document.getElementById('outputResultBox'),
    
    glossaryModal: document.getElementById('glossaryModal'),
    glossaryTableBody: document.getElementById('glossaryTableBody'),
    glossaryCount: document.getElementById('glossaryCount'),
    glossaryKey: document.getElementById('glossaryKey'),
    glossaryVal: document.getElementById('glossaryVal'),
    btnAddGlossary: document.getElementById('btnAddGlossary'),
    
    bookmarkletModal: document.getElementById('bookmarkletModal'),
    bookmarkletLink: document.getElementById('bookmarkletLink'),
    
    settingsModal: document.getElementById('settingsModal'),
    translationEngine: document.getElementById('translationEngine'),
    geminiApiKeyGroup: document.getElementById('geminiApiKeyGroup'),
    geminiApiKey: document.getElementById('geminiApiKey')
};

// --- Initialize App ---
document.addEventListener('DOMContentLoaded', () => {
    initVoices();
    initEventListeners();
    renderGlossaryTable();
    generateBookmarklet();
});

function initVoices() {
    elements.ttsVoice.innerHTML = '';
    const group = document.createElement('optgroup');
    group.label = '🇹🇭 เสียงพากย์ภาษาไทยธรรมชาติ (High Quality Thai Neural Voice)';
    const opt = document.createElement('option');
    opt.value = 'th';
    opt.textContent = '🇹🇭 เสียงภาษาไทยธรรมชาติ (Thai Natural Audio)';
    opt.selected = true;
    group.appendChild(opt);
    elements.ttsVoice.appendChild(group);
}

// --- Event Listeners ---
function initEventListeners() {
    elements.rawTextInput.addEventListener('input', () => {
        const len = elements.rawTextInput.value.length;
        elements.charCounter.textContent = `${len.toLocaleString()} ตัวอักษร`;
    });

    // Smart Concatenate Paste Clipboard Button (Paste 1 + Paste 2 = 12)
    const btnPasteClipboard = document.getElementById('btnPasteClipboard');
    if (btnPasteClipboard) {
        btnPasteClipboard.addEventListener('click', async () => {
            try {
                const clipText = await navigator.clipboard.readText();
                if (clipText && clipText.trim()) {
                    const newText = clipText.trim();
                    const existingText = elements.rawTextInput.value.trim();

                    if (existingText) {
                        elements.rawTextInput.value = existingText + '\n\n' + newText;
                    } else {
                        elements.rawTextInput.value = newText;
                    }

                    const totalLen = elements.rawTextInput.value.length;
                    elements.charCounter.textContent = `${totalLen.toLocaleString()} ตัวอักษร`;
                } else {
                    alert('ไม่พบข้อความใน Clipboard กรุณากดก็อปปี้เนื้อหามาก่อนครับ');
                }
            } catch (err) {
                console.error('Clipboard read error:', err);
                alert('กรุณากด Ctrl + V เพื่อวางข้อความในช่องโดยตรงได้เลยครับ');
            }
        });
    }

    // Option 3: Backend URL Importer Event Listener with Abort Timeout
    const btnFetchUrl = document.getElementById('btnFetchUrl');
    const urlInput = document.getElementById('urlInput');

    if (btnFetchUrl && urlInput) {
        btnFetchUrl.addEventListener('click', async () => {
            const url = urlInput.value.trim();
            if (!url) {
                alert('กรุณาวางลิงก์เว็บนิยาย (URL) ก่อนครับ!');
                return;
            }

            btnFetchUrl.disabled = true;
            btnFetchUrl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> กำลังดูดเนื้อหา...';

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 3500);

            let resultMsg = null;

            try {
                const resp = await fetch(API_BASE + '/api/scrape', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ url: url }),
                    signal: controller.signal
                });

                clearTimeout(timeoutId);
                const data = await resp.json();

                if (data.text) {
                    const existingText = elements.rawTextInput.value.trim();
                    if (existingText) {
                        elements.rawTextInput.value = existingText + '\n\n' + data.text;
                    } else {
                        elements.rawTextInput.value = data.text;
                    }
                    
                    const totalLen = elements.rawTextInput.value.length;
                    elements.charCounter.textContent = `${totalLen.toLocaleString()} ตัวอักษร`;

                    if (data.error || data.title === 'ข้อผิดพลาด URL' || data.title.includes('ป้องกัน') || data.text.includes('ป้องกัน')) {
                        resultMsg = data.text || data.error;
                    } else {
                        resultMsg = `ดูดเนื้อหานิยายเรื่อง "${data.title}" ต่อท้ายเรียบร้อยแล้วครับ! รวมทั้งสิ้น ${totalLen.toLocaleString()} ตัวอักษร`;
                    }
                } else {
                    resultMsg = data.error || 'ไม่สามารถดูดเนื้อหาจาก URL นี้ได้ เนื่องจากเว็บป้องกันการดูดข้อมูล';
                }
            } catch (err) {
                clearTimeout(timeoutId);
                console.error('Fetch URL error:', err);
                if (err.name === 'AbortError') {
                    resultMsg = 'การดูดเนื้อหาจาก URL นี้ใช้เวลานานเกินไป (Timeout)\nเว็บนี้มีระบบป้องกันบอท (เช่น Dek-D / ReadAWrite) กรุณาใช้ปุ่ม Bookmarklet หรือก๊อปปี้ข้อความมาวางแทนครับ';
                } else {
                    resultMsg = 'เกิดข้อผิดพลาดในการดูดเนื้อหาจาก URL กรุณาใช้ปุ่ม Bookmarklet หรือวางข้อความแทนครับ';
                }
            } finally {
                clearTimeout(timeoutId);
                btnFetchUrl.disabled = false;
                btnFetchUrl.innerHTML = '<i class="fa-solid fa-magnet"></i> ดูดนิยายจาก URL';

                if (resultMsg) {
                    setTimeout(() => alert(resultMsg), 50);
                }
            }
        });
    }

    // Drag & Drop
    elements.dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        elements.dropZone.classList.add('dragover');
    });

    elements.dropZone.addEventListener('dragleave', () => {
        elements.dropZone.classList.remove('dragover');
    });

    elements.dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        elements.dropZone.classList.remove('dragover');
        if (e.dataTransfer.files.length > 0) {
            handleFileUpload(e.dataTransfer.files[0]);
        }
    });

    elements.fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleFileUpload(e.target.files[0]);
        }
    });

    // Speed Slider
    elements.ttsSpeed.addEventListener('input', (e) => {
        setSpeed(parseFloat(e.target.value));
    });

    // Modal Triggers (with null checks to prevent crash if element is missing)
    const btnGlossary = document.getElementById('btnGlossaryModal');
    const btnBookmarklet = document.getElementById('btnBookmarkletModal');
    const btnSettings = document.getElementById('btnSettingsModal');
    if (btnGlossary) btnGlossary.addEventListener('click', () => openModal('glossaryModal'));
    if (btnBookmarklet) btnBookmarklet.addEventListener('click', () => openModal('bookmarkletModal'));
    if (btnSettings) btnSettings.addEventListener('click', () => openModal('settingsModal'));

    // Glossary Add
    elements.btnAddGlossary.addEventListener('click', addGlossaryEntry);

    // Settings Engine Change
    elements.translationEngine.addEventListener('change', (e) => {
        if (e.target.value === 'gemini') {
            elements.geminiApiKeyGroup.classList.remove('hidden');
        } else {
            elements.geminiApiKeyGroup.classList.add('hidden');
        }
    });

    // Process Continuous Audio Button
    elements.btnProcessBatch.addEventListener('click', startContinuousProcessing);
}

// --- Speed Controller ---
function setSpeed(speed) {
    elements.ttsSpeed.value = speed;
    elements.speedVal.textContent = `${speed.toFixed(2).replace('.00', '.0')}x`;
    
    document.querySelectorAll('.speed-presets .chip').forEach(chip => {
        chip.classList.toggle('active', parseFloat(chip.textContent) === speed);
    });
}

// --- File Reader ---
function handleFileUpload(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
        elements.rawTextInput.value = e.target.result;
        elements.charCounter.textContent = `${e.target.result.length.toLocaleString()} ตัวอักษร`;
    };
    reader.readAsText(file);
}

// --- Glossary Engine ---
function applyGlossary(text) {
    if (!state.glossary.length) return text;
    let result = text;
    state.glossary.forEach(item => {
        if (item.key && item.val) {
            const regex = new RegExp(escapeRegExp(item.key), 'gi');
            result = result.replace(regex, item.val);
        }
    });
    return result;
}

function escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// --- Translation via Backend Server ---
async function translateFullText(text, srcLang, tgtLang) {
    if (srcLang === tgtLang) return text;

    try {
        const resp = await fetch(API_BASE + '/api/translate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: text, src: srcLang, tgt: tgtLang })
        });

        if (resp.ok) {
            const data = await resp.json();
            return data.translatedText || text;
        }
    } catch (err) {
        console.warn('Backend translation fallback:', err);
    }

    return text;
}

// --- Real Thai MP3 Audio Fetch via Backend Server ---
async function fetchRealThaiAudioBlob(text, langCode) {
    const resp = await fetch(API_BASE + '/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text, lang: langCode })
    });

    if (!resp.ok) {
        throw new Error('TTS server error');
    }

    return await resp.blob();
}

// --- Main Continuous Processing Pipeline with Dynamic Live Progress ---
async function startContinuousProcessing() {
    const rawText = elements.rawTextInput.value.trim();
    if (!rawText) {
        alert('กรุณาวางข้อความนิยาย หรืออัปโหลดไฟล์ก่อนครับ!');
        return;
    }

    state.isProcessing = true;
    elements.btnProcessBatch.disabled = true;
    elements.batchProgressCard.classList.remove('hidden');
    elements.statStatusBadge.className = 'badge badge-success';
    elements.statStatusBadge.textContent = 'กำลังประมวลผล...';

    const srcLang = elements.sourceLang.value;
    const tgtLang = elements.targetLang.value || 'th';
    const speedRate = parseFloat(elements.ttsSpeed.value);

    const hasThaiChars = /[\u0e00-\u0e7f]/.test(rawText);
    const isEnglish = !hasThaiChars && srcLang !== 'th';

    // Calculate realistic progress duration based on text length
    const totalChars = rawText.length;
    const estimatedSeconds = Math.max(8, Math.min(50, Math.ceil(totalChars / (isEnglish ? 750 : 1500))));

    let currentPct = 5;
    updateProgress(currentPct, isEnglish ? 'กำลังเตรียมแปลภาษาอังกฤษ...' : 'กำลังเตรียมข้อความนิยาย...');

    const stepIntervalMs = Math.max(150, Math.floor((estimatedSeconds * 1000) / 92));

    const progressInterval = setInterval(() => {
        if (currentPct < 96) {
            currentPct += 1;
            let statusMsg = '';
            if (isEnglish) {
                if (currentPct < 45) {
                    statusMsg = `กำลังแปลภาษาอังกฤษเป็นภาษาไทยอย่างสละสลวย (${currentPct}%)...`;
                } else if (currentPct < 85) {
                    statusMsg = `กำลังพากย์เสียงภาษาไทย 20 คอร์ขนานกัน (${currentPct}%)...`;
                } else {
                    statusMsg = `กำลังประกอบไฟล์เสียง MP3 พากย์ไทยทั้งหมด (${currentPct}%)...`;
                }
            } else {
                if (currentPct < 75) {
                    statusMsg = `กำลังพากย์เสียงภาษาไทยอย่างรวดเร็ว (${currentPct}%)...`;
                } else {
                    statusMsg = `กำลังประกอบไฟล์เสียง MP3 ฟังยาวต่อเนื่อง (${currentPct}%)...`;
                }
            }
            updateProgress(currentPct, statusMsg);
        }
    }, stepIntervalMs);

    try {
        // Step 1: Apply Glossary
        const preparedText = applyGlossary(rawText);

        // Step 2: Translate English ➔ Thai if text is in English
        let translatedText = preparedText;

        if (isEnglish) {
            translatedText = await translateFullText(preparedText, srcLang, tgtLang);
        }

        // Step 3: Generate Real MP3 Audio
        const audioBlob = await fetchRealThaiAudioBlob(translatedText, tgtLang);

        clearInterval(progressInterval);
        updateProgress(100, '🎉 สังเคราะห์ไฟล์เสียง MP3 พากย์ไทยเสร็จเรียบร้อย!');

        state.finalAudioBlob = audioBlob;
        if (state.finalAudioUrl) URL.revokeObjectURL(state.finalAudioUrl);
        state.finalAudioUrl = URL.createObjectURL(audioBlob);

        // Render Output Result Card
        renderOutputCard(translatedText, state.finalAudioUrl, speedRate);

    } catch (err) {
        clearInterval(progressInterval);
        console.error('Error generating audio:', err);
        alert('เกิดข้อผิดพลาดในการสร้างไฟล์เสียง กรุณาลองใหม่อีกครั้งครับ');
    } finally {
        clearInterval(progressInterval);
        state.isProcessing = false;
        elements.btnProcessBatch.disabled = false;
        elements.statStatusBadge.textContent = 'พร้อมดาวน์โหลด MP3';
    }
}

function updateProgress(percent, statusMsg) {
    elements.progressStatusText.textContent = statusMsg;
    elements.progressPercentText.textContent = `${percent}%`;
    elements.progressBarFill.style.width = `${percent}%`;
}

function renderOutputCard(text, audioUrl, speedRate) {
    const charCount = text.length;
    const filename = `AddMeNovel_Thai_Audio_${Date.now()}.mp3`;

    elements.outputResultBox.className = 'output-result-box';
    elements.outputResultBox.innerHTML = `
        <div class="result-header">
            <div class="result-icon"><i class="fa-solid fa-circle-check text-accent"></i></div>
            <div>
                <h3><i class="fa-solid fa-volume-high"></i> ไฟล์เสียง MP3 พากย์ไทยพร้อมใช้งานแล้ว!</h3>
                <p class="result-sub">ขนาดเนื้อหา ${charCount.toLocaleString()} ตัวอักษร | ความเร็ว ${speedRate}x</p>
            </div>
        </div>

        <div class="result-body margin-top-md">
            <label><i class="fa-solid fa-quote-left"></i> ตัวอย่างเนื้อหาภาษาไทย:</label>
            <div class="preview-text">${escapeHtml(text.substring(0, 350))}...</div>
        </div>

        <div class="result-actions margin-top-md">
            <audio id="mainAudioPlayer" controls src="${audioUrl}" class="width-100"></audio>
            <div class="action-buttons margin-top-md">
                <a class="btn btn-primary btn-xl width-100" href="${audioUrl}" download="${filename}">
                    <i class="fa-solid fa-file-audio"></i> ดาวน์โหลดไฟล์เสียง MP3 (AddMeNovel Audio File)
                </a>
            </div>
        </div>
    `;

    setTimeout(() => {
        const player = document.getElementById('mainAudioPlayer');
        if (player) player.playbackRate = speedRate;
    }, 100);
}

// --- Glossary Management ---
function renderGlossaryTable() {
    elements.glossaryTableBody.innerHTML = '';
    elements.glossaryCount.textContent = state.glossary.length;

    if (state.glossary.length === 0) {
        elements.glossaryTableBody.innerHTML = `<tr><td colspan="3" style="text-align:center; color: var(--text-muted);">ยังไม่มีรายการคำศัพท์ในพจนานุกรม</td></tr>`;
        return;
    }

    state.glossary.forEach((item, idx) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><code>${escapeHtml(item.key)}</code></td>
            <td><strong>${escapeHtml(item.val)}</strong></td>
            <td>
                <button class="btn btn-outline-danger" onclick="removeGlossaryEntry(${idx})" style="padding:4px 8px;">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        `;
        elements.glossaryTableBody.appendChild(tr);
    });
}

function addGlossaryEntry() {
    const key = elements.glossaryKey.value.trim();
    const val = elements.glossaryVal.value.trim();

    if (!key || !val) {
        alert('กรุณากรอกทั้งคำเดิมและคำแปลไทยครับ');
        return;
    }

    state.glossary.push({ key, val });
    localStorage.setItem('addmenovel_glossary', JSON.stringify(state.glossary));
    
    elements.glossaryKey.value = '';
    elements.glossaryVal.value = '';
    renderGlossaryTable();
}

function removeGlossaryEntry(idx) {
    state.glossary.splice(idx, 1);
    localStorage.setItem('addmenovel_glossary', JSON.stringify(state.glossary));
    renderGlossaryTable();
}

// --- Bookmarklet Generator ---
function generateBookmarklet() {
    const code = `javascript:(function(){
        var title = document.title || 'นิยายที่ดูดมา';
        var bodyText = document.body.innerText || '';
        var data = { title: title, text: bodyText };
        window.open('http://localhost:8888/index.html?import=' + encodeURIComponent(JSON.stringify(data)), '_blank');
    })();`;

    elements.bookmarkletLink.href = code;
}

// --- Modals ---
function openModal(id) {
    document.getElementById(id).classList.remove('hidden');
}

function closeModal(id) {
    document.getElementById(id).classList.add('hidden');
}

function saveSettings() {
    state.settings.engine = elements.translationEngine.value;
    state.settings.geminiKey = elements.geminiApiKey.value.trim();
    localStorage.setItem('addmenovel_settings', JSON.stringify(state.settings));
    closeModal('settingsModal');
    alert('บันทึกตั้งค่าเรียบร้อยแล้วครับ!');
}

// --- Utility Functions ---
function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
