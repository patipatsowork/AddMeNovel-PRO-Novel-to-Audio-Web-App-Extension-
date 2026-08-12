/* ==========================================================================
   AddMeNovel PRO Chrome Extension - Content Script Logic
   ========================================================================== */

(function () {
    // Avoid double injection
    if (document.getElementById('addmenovel-wrapper')) return;

    // Initialize global variable for accumulated text
    let localAccumulated = '';
    let localCount = 0;

    function updateButtonUI() {
        const floatingBtn = document.getElementById('addmenovel-floating-btn');
        if (!floatingBtn) return;
        const tooltip = document.getElementById('addmenovel-tooltip');
        
        if (localCount > 0) {
            floatingBtn.innerHTML = `⚡ ก็อป (สะสม) <span class="addmenovel-badge">${localCount}</span>`;
            floatingBtn.classList.add('has-items');
            if (tooltip) {
                tooltip.innerHTML = `📦 <b>ในตะกร้าตอนนี้:</b><br/>สะสม: <b style="color:#00f2fe">${localCount} ตอน</b><br/>ความยาว: <b style="color:#38ef7d">${localAccumulated.length.toLocaleString()} ตัวอักษร</b>`;
                tooltip.classList.remove('addmenovel-hidden-tooltip');
            }
        } else {
            floatingBtn.innerHTML = `⚡ ก็อป (สะสม)`;
            floatingBtn.classList.remove('has-items');
            if (tooltip) tooltip.classList.add('addmenovel-hidden-tooltip');
        }
    }

    // --- Step 1: Automatically Unblock Anti-Copy Restrictions ---
    function unblockAntiCopy() {
        const style = document.createElement('style');
        style.innerHTML = `
            * {
                -webkit-user-select: text !important;
                -moz-user-select: text !important;
                -ms-user-select: text !important;
                user-select: text !important;
            }
        `;
        (document.head || document.documentElement).appendChild(style);

        // Only intercept copy/selection/contextmenu events so we don't break video controls, seeking, keyboard shortcuts, or media players
        const events = ['contextmenu', 'copy', 'cut', 'paste', 'selectstart'];
        events.forEach(evtName => {
            document.addEventListener(evtName, (e) => {
                const target = e.target;
                if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
                    return;
                }
                e.stopPropagation();
            }, true);
        });
    }
    unblockAntiCopy();

    // --- Step 2: Inject Floating Button ---
    function createFloatingButton() {
        const wrapper = document.createElement('div');
        wrapper.id = 'addmenovel-wrapper';

        const btn = document.createElement('button');
        btn.id = 'addmenovel-floating-btn';
        btn.innerHTML = `⚡ ก็อป (สะสม)`;
        btn.title = 'คลิกเพื่อก็อปปี้นิยายหน้านี้และสะสมต่อจากตอนเดิม';

        const clearBtn = document.createElement('button');
        clearBtn.id = 'addmenovel-clear-btn';
        clearBtn.innerHTML = `🗑️`;
        clearBtn.title = 'ล้างตะกร้าสะสมนิยายทั้งหมด';

        const tooltip = document.createElement('div');
        tooltip.id = 'addmenovel-tooltip';
        tooltip.className = 'addmenovel-hidden-tooltip';

        wrapper.appendChild(tooltip);
        wrapper.appendChild(btn);
        wrapper.appendChild(clearBtn);

        const toast = document.createElement('div');
        toast.id = 'addmenovel-toast';
        toast.innerText = 'กำลังก็อปปี้นิยาย...';

        document.body.appendChild(wrapper);
        document.body.appendChild(toast);

        // Function to set visibility
        function setButtonVisibility(enabled) {
            if (enabled) {
                wrapper.classList.remove('addmenovel-hidden');
                wrapper.style.setProperty('display', 'flex', 'important');
            } else {
                wrapper.classList.add('addmenovel-hidden');
                wrapper.style.setProperty('display', 'none', 'important');
            }
        }

        // Read saved ON/OFF setting and accumulated text from Extension Storage
    if (chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(['showFloatingBtn', 'accumulated_novel', 'accumulated_count'], (result) => {
            const isEnabled = result.showFloatingBtn !== false;
            setButtonVisibility(isEnabled);
            localAccumulated = result.accumulated_novel || '';
            localCount = result.accumulated_count || 0;
            updateButtonUI();
        });
    }

    // Action Handlers
    btn.addEventListener('click', handleScrapeAndCopyOnly);
    clearBtn.addEventListener('click', () => {
        localAccumulated = '';
        localCount = 0;
        updateButtonUI();
        chrome.storage.local.set({ accumulated_novel: '', accumulated_count: 0 }, () => {
            showToast('🗑️ ล้างตะกร้าสะสมเรียบร้อยแล้ว เริ่มก็อปใหม่ได้เลย!');
        });
    });

        // Listen for storage changes from other tabs to keep basket synchronized
        chrome.storage.onChanged.addListener((changes, areaName) => {
            if (areaName === 'local') {
                let needsUpdate = false;
                
                if (changes.showFloatingBtn !== undefined) {
                    setButtonVisibility(changes.showFloatingBtn.newValue !== false);
                }
                
                if (changes.accumulated_novel !== undefined) {
                    localAccumulated = changes.accumulated_novel.newValue || '';
                    needsUpdate = true;
                }
                
                if (changes.accumulated_count !== undefined) {
                    localCount = changes.accumulated_count.newValue || 0;
                    needsUpdate = true;
                }
                
                if (needsUpdate) {
                    updateButtonUI();
                }
            }
        });

        // Listen for messages from Extension Popup (popup.js)
        chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
            if (msg.action === 'toggle_floating_btn') {
                setButtonVisibility(msg.enabled);
                sendResponse({ status: 'ok' });
            } else if (msg.action === 'trigger_scrape_from_popup') {
                handleScrapeAndCopyOnly();
                sendResponse({ status: 'ok' });
            }
            return true;
        });
    } // <-- MISSING BRACE RESTORED HERE

    // --- Step 3: Precision Novel Content Extractor ---
    function extractNovelContent() {
        let title = document.title || 'นิยายที่ดูดจากเว็บ';
        let extractedText = '';

        // Priority 0: Check if user has highlighted/selected text on screen
        const userSelection = window.getSelection ? window.getSelection().toString().trim() : '';
        if (userSelection && userSelection.length > 30) {
            return { title: cleanTitle(title), text: userSelection };
        }

        // Priority 1: Site-specific rules for 100% accuracy on known sites
        const siteSpecificSelectors = [
            // Webnovel
            '.cha-words', 'div[class*="cha-content"]', '.chapter-entity', '.j_chapterBox',
            // Wattpad & similar common chapter containers
            '.panel-reading', '.reading-content', '.chapter-content', 'pre.story-text',
            // Dek-D
            '#story-body', '.story-detail', '#content_area',
            // ReadAWrite / Tunwalai / FictionLog
            '.read-content', '#raw-reading-content', '.story-content'
        ];
        
        let targetElement = null;
        for (const sel of siteSpecificSelectors) {
            const el = document.querySelector(sel);
            if (el && el.innerText && el.innerText.trim().length > 100) {
                targetElement = el;
                break;
            }
        }

        if (targetElement) {
            const clone = targetElement.cloneNode(true);
            const badSelectors = ['script', 'style', 'nav', 'header', 'footer', 'iframe', 'button', '.ads', '.comment-section'];
            badSelectors.forEach(sel => {
                clone.querySelectorAll(sel).forEach(el => el.remove());
            });
            clone.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
            clone.querySelectorAll('p, div').forEach(block => block.append('\n'));
            
            let rawText = clone.innerText || clone.textContent || '';
            const lines = rawText.split('\n').map(line => line.trim()).filter(line => line.length > 2);
            extractedText = lines.join('\n\n');
            return { title: cleanTitle(title), text: extractedText };
        }

        // Priority 2: Pre-clean DOM and use Readability.js
        if (typeof Readability !== 'undefined') {
            try {
                const documentClone = document.cloneNode(true);
                
                const preCleanSelectors = [
                    'script', 'style', 'nav', 'header', 'footer', 'aside', 'iframe', 'button',
                    '[class*="share"]', '[class*="tags"]', '[class*="social"]', '[class*="author"]',
                    '[id*="share"]', '[id*="tags"]', '[id*="social"]', '[class*="comments"]'
                ];
                preCleanSelectors.forEach(sel => {
                    documentClone.querySelectorAll(sel).forEach(el => el.remove());
                });

                const reader = new Readability(documentClone);
                const article = reader.parse();
                
                if (article && article.textContent && article.textContent.trim().length > 50) {
                    let rawText = article.textContent;
                    
                    const garbagePatterns = [
                        /^ความคิดเห็น/i, /^คอมเมนต์/i, /^ตอนถัดไป/i, /^ตอนก่อนหน้า/i,
                        /^เข้าสู่ระบบ/i, /^สมัครสมาชิก/i, /^แชร์/i, /^ติดตาม/i,
                        /^รายงาน/i, /^หน้าหลัก/i, /^นิยายทั้งหมด/i, /^สถิติ/i, /^แท็ก/i,
                        /^#/, /^Share$/i, /^Send$/i, /^YOU ARE READING/i, /^by /i,
                        /Post to Your Profile/i, /Share via Email/i,
                        /Facebook/i, /Twitter/i, /Pinterest/i, /Tumblr/i, /Action/i
                    ];

                    const lines = rawText.split('\n')
                        .map(line => line.trim())
                        .filter(line => {
                            if (line.length < 2) return false;
                            return !garbagePatterns.some(pat => pat.test(line));
                        });

                    extractedText = lines.join('\n\n');
                    
                    if (article.title) {
                        title = article.title;
                    }
                    
                    return { title: cleanTitle(title), text: extractedText };
                }
            } catch (e) {
                console.warn('Readability parsing failed, falling back...', e);
            }
        }

        // Fallback
        let fallbackText = document.body.innerText || '';
        const lines = fallbackText.split('\n').map(line => line.trim()).filter(line => line.length > 2);
        extractedText = lines.join('\n\n');
        return { title: cleanTitle(title), text: extractedText };
    }

    function cleanTitle(title) {
        return title.replace(/[-|].*?$/, '').replace(/Dek-D.*/i, '').replace(/Webnovel.*/i, '').trim();
    }

    // --- Step 4: Copy ONLY to Clipboard without opening tabs! ---
    function handleScrapeAndCopyOnly() {
        try {
            // Run immediately without setTimeout to preserve User Gesture Context
            const data = extractNovelContent();

            if (!data.text || data.text.length < 20) {
                showToast('⚠️ ไม่พบเนื้อหานิยาย กรุณาลองคลุมดำเลือกข้อความบนหน้าจอก่อนกดปุ่มครับ');
                return;
            }

            // Construct new text synchronously
            if (localAccumulated.length > 0) {
                localAccumulated = localAccumulated + '\n\n---\n\n' + data.text;
                localCount++;
            } else {
                localAccumulated = data.text;
                localCount = 1;
            }

            updateButtonUI();
            
            // Animation logic
            const theBtn = document.getElementById('addmenovel-floating-btn');
            if (theBtn) {
                theBtn.classList.remove('pop-anim');
                void theBtn.offsetWidth; // Trigger reflow
                theBtn.classList.add('pop-anim');
                
                const plusOne = document.createElement('div');
                plusOne.innerText = '+1';
                plusOne.className = 'addmenovel-flying-plus';
                const rect = theBtn.getBoundingClientRect();
                plusOne.style.left = (rect.left + rect.width / 2) + 'px';
                plusOne.style.top = rect.top + 'px';
                document.body.appendChild(plusOne);
                setTimeout(() => plusOne.remove(), 800);
            }

            function saveAndToast(msg) {
                chrome.storage.local.set({ accumulated_novel: localAccumulated, accumulated_count: localCount }, () => {
                    // Only show toast if it's a warning or fallback alert
                    if (msg && !msg.includes('🎉')) {
                        showToast(msg);
                    }
                });
            }

            const totalLen = localAccumulated.length.toLocaleString();

            try {
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(localAccumulated).then(() => {
                        saveAndToast(`🎉 สะสมตอนใหม่สำเร็จ! (รวม ${totalLen} ตัวอักษร) คัดลอกทั้งหมดลง Clipboard แล้ว!`);
                    }).catch(err => {
                        console.warn('Clipboard API error:', err);
                        fallbackCopy();
                    });
                } else {
                    fallbackCopy();
                }
            } catch (err) {
                console.warn('Clipboard sync error:', err);
                fallbackCopy();
            }

            function fallbackCopy() {
                const textArea = document.createElement("textarea");
                textArea.value = localAccumulated;
                textArea.style.position = "fixed";
                textArea.style.left = "-999999px";
                textArea.style.top = "-999999px";
                document.body.appendChild(textArea);
                textArea.focus();
                textArea.select();
                try {
                    document.execCommand('copy');
                    saveAndToast(`🎉 สะสมตอนใหม่สำเร็จ! (รวม ${totalLen} ตัวอักษร) คัดลอกลง Clipboard ด้วยระบบสำรองแล้ว!`);
                } catch (e) {
                    console.error('Fallback copy failed', e);
                    saveAndToast(`✅ สะสมในระบบแล้ว! แต่ไม่สามารถคัดลอกลง Clipboard อัตโนมัติได้`);
                }
                document.body.removeChild(textArea);
            }
        } catch (globalError) {
            alert("Crash in AddMeNovel: " + globalError.message + "\n\n" + globalError.stack);
        }
    }

    function showToast(msg) {
        const toast = document.getElementById('addmenovel-toast');
        if (toast) {
            toast.innerText = msg;
            toast.classList.add('show');
            setTimeout(() => toast.classList.remove('show'), 3500);
        }
    }

    // Initialize button after DOM load
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
        createFloatingButton();
    } else {
        document.addEventListener('DOMContentLoaded', createFloatingButton);
    }
})();
