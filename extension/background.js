// Background service worker: automatic hourly Chrome Web Store self-update (zero telemetry).
const UPDATE_ALARM = "utm_pixel_autoupdate";

function ensureUpdateAlarm() {
  chrome.alarms.create(UPDATE_ALARM, { periodInMinutes: 60 });
}

function runUpdateCheck() {
  try {
    chrome.runtime.requestUpdateCheck((status) => {
      if (status === "update_available") {
        setTimeout(() => chrome.runtime.reload(), 300);
      }
    });
  } catch {}
}

chrome.runtime.onInstalled.addListener(() => { ensureUpdateAlarm(); });
chrome.runtime.onStartup.addListener(() => { ensureUpdateAlarm(); runUpdateCheck(); });
chrome.runtime.onUpdateAvailable.addListener(() => { setTimeout(() => chrome.runtime.reload(), 150); });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === UPDATE_ALARM) runUpdateCheck();
});
