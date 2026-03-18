/**
 * Utility for translating text using Google Translate's free API endpoint.
 * Note: This endpoint is unauthenticated and might have rate limits.
 * For a production app, a robust backend or authenticated API is recommended.
 */
class Translator {
  static async translateText(text, targetLang = 'vi') {
    if (!text || text.trim() === '') return '';

    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const data = await response.json();
      
      // Google API returns array of segments: [ [ [translatedText, originalText, null, null, null] ] ]
      if (data && data[0]) {
        return data[0].map(segment => segment[0]).join('');
      }
      return text; // Fallback to original text if format is weird
    } catch (error) {
      console.error('VietVoice Translation Error:', error);
      return text; // Return original on error to prevent complete silence
    }
  }
}

// Attach to window so content.js can access it
window.VietVoiceTranslator = Translator;
