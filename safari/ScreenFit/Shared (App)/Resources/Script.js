function show(platform, enabled, useSettingsInsteadOfPreferences) {
    document.body.classList.add(`platform-${platform}`);

    if (useSettingsInsteadOfPreferences) {
        const btn = document.querySelector('button.open-preferences');
        if (btn) {
            btn.innerText = '退出并打开 Safari 设置…';
        }
    }

    if (typeof enabled === 'boolean') {
        document.body.classList.toggle('state-on', enabled);
        document.body.classList.toggle('state-off', !enabled);
    } else {
        document.body.classList.remove('state-on');
        document.body.classList.remove('state-off');
    }
}

function openPreferences() {
    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.controller) {
        window.webkit.messageHandlers.controller.postMessage('open-preferences');
    }
}

const prefButton = document.querySelector('button.open-preferences');
if (prefButton) {
    prefButton.addEventListener('click', openPreferences);
}
