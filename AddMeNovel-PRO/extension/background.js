/* ==========================================================================
   AddMeNovel PRO Chrome Extension - Background Service Worker
   ========================================================================== */

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'import_novel') {
        fetch('http://localhost:8888/api/import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: request.title, text: request.text })
        })
        .then(res => res.json())
        .then(data => {
            chrome.tabs.create({ url: 'http://localhost:8888/index.html' });
            sendResponse({ success: true });
        })
        .catch(err => {
            console.error('Background fetch error:', err);
            sendResponse({ success: false, error: err.toString() });
        });

        return true; // Keep message channel open for async response
    }
});
