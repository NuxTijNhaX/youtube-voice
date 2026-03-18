/**
 * VietVoice YouTube - Content Script
 * Injected into all youtube.com pages
 */

let vietVoiceEnabled = false;
let currentSpeed = 1.0;
let currentVoiceURI = '';

let observer = null;
let currentUtterance = null;
let isSpeaking = false;
let originalVolume = 1.0;
let videoElement = null;
let lastSpokenText = '';

// SVG icon paths (loaded dynamically)
let svgIconInactive = '';
let svgIconActive = '';

// Load SVG icons from files
async function loadSvgIcons() {
  try {
    const [inactiveResponse, activeResponse] = await Promise.all([
      fetch(chrome.runtime.getURL('icons/icon-inactive.svg')),
      fetch(chrome.runtime.getURL('icons/icon-active.svg'))
    ]);
    svgIconInactive = await inactiveResponse.text();
    svgIconActive = await activeResponse.text();
  } catch (e) {
    console.error('VietVoice: Failed to load SVG icons', e);
  }
}

// Initialization
async function init() {
  console.log('VietVoice Extension Initializing...');
  
  // Load SVG icons first
  await loadSvgIcons();
  
  // Load settings
  chrome.storage.local.get(['vietVoiceEnabled', 'vietVoiceSpeed', 'vietVoiceURI'], (result) => {
    if (result.vietVoiceEnabled !== undefined) vietVoiceEnabled = result.vietVoiceEnabled;
    if (result.vietVoiceSpeed !== undefined) currentSpeed = result.vietVoiceSpeed;
    if (result.vietVoiceURI !== undefined) currentVoiceURI = result.vietVoiceURI;
    
    injectUI();
    
    if (vietVoiceEnabled) {
      startObserving();
    }
  });

  // Listen for storage changes from popup
  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local') {
      if (changes.vietVoiceSpeed) currentSpeed = changes.vietVoiceSpeed.newValue;
      if (changes.vietVoiceURI) currentVoiceURI = changes.vietVoiceURI.newValue;
    }
  });

  // Watch for page navigation (YouTube is an SPA)
  const bodyObserver = new MutationObserver(() => {
    injectUI();
  });
  bodyObserver.observe(document.body, { childList: true, subtree: true });
}

function injectUI() {
  const bottomControls = document.querySelector('.ytp-chrome-bottom');
  const leftControls = document.querySelector('.ytp-left-controls');
  
  if (!bottomControls) return; // Player not ready or available

  if (document.getElementById('vietvoice-btn')) return; // Already injected

  const btn = document.createElement('button');
  btn.id = 'vietvoice-btn';
  btn.className = 'ytp-button vietvoice-toggle-btn vietvoice-center-btn';
  btn.setAttribute('data-title', vietVoiceEnabled ? 'Tắt VietVoice' : 'Bật VietVoice');
  btn.innerHTML = vietVoiceEnabled ? svgIconActive : svgIconInactive;
  
  btn.addEventListener('click', () => {
    vietVoiceEnabled = !vietVoiceEnabled;
    chrome.storage.local.set({ vietVoiceEnabled: vietVoiceEnabled });
    
    btn.innerHTML = vietVoiceEnabled ? svgIconActive : svgIconInactive;
    btn.setAttribute('data-title', vietVoiceEnabled ? 'Tắt VietVoice' : 'Bật VietVoice');
    
    if (vietVoiceEnabled) {
      showToast('VietVoice Đã Bật');
      startObserving();
    } else {
      showToast('VietVoice Đã Tắt');
      stopObserving();
    }
  });

  // Insert at the end of left controls for center positioning
  if (leftControls) {
    leftControls.appendChild(btn);
  } else {
    bottomControls.appendChild(btn);
  }
}

function showToast(message) {
  let toast = document.getElementById('vietvoice-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'vietvoice-toast';
    toast.className = 'vietvoice-toast';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.remove('hiding');
  
  setTimeout(() => {
    toast.classList.add('hiding');
  }, 3000);
}

function startObserving() {
  console.log('VietVoice: Starting observer');
  const captionWindowContainer = document.querySelector('#movie_player .ytp-caption-window-container');
  
  videoElement = document.querySelector('video.html5-main-video');
  
  if (!captionWindowContainer) {
    console.warn('VietVoice: Caption container not found. Are CC enabled?');
    // We could periodically check or prompt user
    setTimeout(() => {
      if (vietVoiceEnabled && !observer) startObserving();
    }, 2000);
    return;
  }

  // We need to observe the text content of the captions
  observer = new MutationObserver(handleSubtitlesAdded);
  
  observer.observe(captionWindowContainer, {
    childList: true,
    subtree: true,
    characterData: true
  });
}

function stopObserving() {
  if (observer) {
    observer.disconnect();
    observer = null;
  }
  stopSpeaking();
  restoreVolume();
  lastSpokenText = '';
}

function extractTextFromCaptions(container) {
  // Extract visible text from segments
  const segments = container.querySelectorAll('.ytp-caption-segment');
  if (!segments || segments.length === 0) return '';
  
  let text = '';
  segments.forEach(seg => {
    text += seg.textContent + ' ';
  });
  return text.trim();
}


let translateTimeout = null;

function handleSubtitlesAdded(mutations) {
  if (!vietVoiceEnabled) return;

  const captionWindowContainer = document.querySelector('#movie_player .ytp-caption-window-container');
  if (!captionWindowContainer) return;

  const newText = extractTextFromCaptions(captionWindowContainer);
  
  if (newText && newText !== lastSpokenText) {
    // Debounce to avoid repeating rapidly updating fragments
    if (translateTimeout) clearTimeout(translateTimeout);
    
    translateTimeout = setTimeout(() => {
        // Double check it hasn't changed or been spoken
        const currentText = extractTextFromCaptions(captionWindowContainer);
        if (currentText && currentText !== lastSpokenText) {
             lastSpokenText = currentText;
            processText(currentText);
        }
    }, 200); // Wait 200ms to see if more fragments assemble
  }
}

async function processText(text) {
  if (!text) return;
  
  console.log('VietVoice: Detected subtitle ->', text);
  
  try {
    const translatedText = await window.VietVoiceTranslator.translateText(text, 'vi');
    console.log('VietVoice: Translated ->', translatedText);
    speak(translatedText);
  } catch (e) {
    console.error('VietVoice: Translation failed', e);
  }
}

function speak(text) {
  if (!text) return;

  // Cancel any ongoing speech to keep in sync
  window.speechSynthesis.cancel();

  currentUtterance = new SpeechSynthesisUtterance(text);
  
  // Apply settings
  currentUtterance.rate = currentSpeed;
  
  // Set voice
  let voices = window.speechSynthesis.getVoices();
  let selectedVoice = voices.find(v => v.voiceURI === currentVoiceURI);
  if (!selectedVoice) {
    selectedVoice = voices.find(v => v.lang.startsWith('vi')); // Fallback to any Vietnamese voice
  }
  if (selectedVoice) {
    currentUtterance.voice = selectedVoice;
  }
  
  currentUtterance.onstart = () => {
    isSpeaking = true;
    lowerVolume();
  };
  
  currentUtterance.onend = () => {
    isSpeaking = false;
    restoreVolume();
  };
  
  currentUtterance.onerror = (e) => {
    console.error('VietVoice: TTS Error', e);
    isSpeaking = false;
    restoreVolume();
  };

  window.speechSynthesis.speak(currentUtterance);
}

function lowerVolume() {
  if (!videoElement) videoElement = document.querySelector('video.html5-main-video');
  if (videoElement && !isSpeaking) {
    // Only save original volume if we aren't already speaking
    originalVolume = videoElement.volume;
  }
  
  if (videoElement) {
    videoElement.volume = 0.2; // Lower to 20%
  }
}

function restoreVolume() {
  if (!videoElement) return;
  
  // If we are no longer speaking, restore volume
  // Wait a small bit in case another sentence starts immediately
  setTimeout(() => {
      if (!isSpeaking && videoElement) {
         videoElement.volume = originalVolume;
      }
  }, 300);
}

// Ensure voices are loaded (Chrome sometimes loads them asynchronously)
if (window.speechSynthesis.getVoices().length === 0) {
  window.speechSynthesis.onvoiceschanged = () => {
     // Ready
  };
}

// Start
init();
