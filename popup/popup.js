document.addEventListener('DOMContentLoaded', () => {
  const voiceSelect = document.getElementById('voiceSelect');
  const speedSelect = document.getElementById('speedSelect');
  const statusMessage = document.getElementById('statusMessage');

  // Load saved settings
  chrome.storage.local.get(['vietVoiceSpeed', 'vietVoiceURI'], (result) => {
    if (result.vietVoiceSpeed) {
      speedSelect.value = result.vietVoiceSpeed.toString();
    }
    
    // Populate voices
    populateVoiceList(result.vietVoiceURI);
  });

  // Handle speed change
  speedSelect.addEventListener('change', (e) => {
    const speed = parseFloat(e.target.value);
    chrome.storage.local.set({ vietVoiceSpeed: speed }, () => {
      showStatus('Đã lưu tốc độ');
      notifyContentScript();
    });
  });

  // Handle voice change
  voiceSelect.addEventListener('change', (e) => {
    const voiceURI = e.target.value;
    chrome.storage.local.set({ vietVoiceURI: voiceURI }, () => {
      showStatus('Đã lưu giọng đọc');
      notifyContentScript();
    });
  });

  function populateVoiceList(savedURI) {
    let voices = speechSynthesis.getVoices();
    
    // Filter Vietnamese voices
    let viVoices = voices.filter(v => v.lang.startsWith('vi'));
    
    if (viVoices.length === 0) {
      voiceSelect.innerHTML = '<option value="">Không tìm thấy giọng tiếng Việt</option>';
      return;
    }

    voiceSelect.innerHTML = '';
    viVoices.forEach(voice => {
      let option = document.createElement('option');
      option.value = voice.voiceURI;
      option.textContent = `${voice.name} (${voice.lang})`;
      if (voice.voiceURI === savedURI) {
        option.selected = true;
      }
      voiceSelect.appendChild(option);
    });

    // If no voice selected but we have voices, save the first one as default
    if (!savedURI && viVoices.length > 0) {
      chrome.storage.local.set({ vietVoiceURI: viVoices[0].voiceURI });
    }
  }

  // Handle voices changing asynchronously
  speechSynthesis.onvoiceschanged = () => {
    chrome.storage.local.get(['vietVoiceURI'], (result) => {
      populateVoiceList(result.vietVoiceURI);
    });
  };

  function showStatus(msg) {
    statusMessage.textContent = msg;
    setTimeout(() => {
      statusMessage.textContent = '';
    }, 2000);
  }

  function notifyContentScript() {
    // Optionally notify content script to update its current uttering speed
  }
});
