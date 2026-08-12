/* ==========================================================================
   AddMeNovel PRO Chrome Extension - Extension Popup Controller Logic
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    const toggleSwitch = document.getElementById('toggleFloatingBtn');

    // 1. Load saved setting
    chrome.storage.local.get(['showFloatingBtn'], (result) => {
        const isEnabled = result.showFloatingBtn !== false; // Default true
        toggleSwitch.checked = isEnabled;
    });

    // 2. Toggle Floating Button ON/OFF
    toggleSwitch.addEventListener('change', (e) => {
        const isEnabled = e.target.checked;
        chrome.storage.local.set({ showFloatingBtn: isEnabled }, () => {
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                if (tabs[0] && tabs[0].id) {
                    chrome.tabs.sendMessage(tabs[0].id, {
                        action: 'toggle_floating_btn',
                        enabled: isEnabled
                    }).catch(() => {});
                }
            });
        });
    });
});
