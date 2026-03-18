chrome.runtime.onInstalled.addListener(() => {
  console.log('VietVoice YouTube Extension Installed');
  
  // Set default settings
  chrome.storage.local.get(['vietVoiceSpeed', 'vietVoiceEnabled'], (result) => {
    if (result.vietVoiceSpeed === undefined) {
      chrome.storage.local.set({ vietVoiceSpeed: 1.0 });
    }
    if (result.vietVoiceEnabled === undefined) {
      chrome.storage.local.set({ vietVoiceEnabled: false });
    }
  });
});

// Since we are using content_scripts directly for YouTube, 
// the background script mostly acts as a service worker lifecycle manager
// or could handle cross-origin translation requests if needed.

/*
// Example of handling message if we need proxy translation via background script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'translate') {
    // Perform translation here to bypass CORS issues if directly calling from content script
  }
});
*/
