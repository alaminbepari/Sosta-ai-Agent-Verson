import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialVadState,
  detectLanguageMetadata,
  detectSpeechLocale,
  evaluateVadFrame,
  extractSafeTranscript,
  formatRecordingDuration,
  formatVoiceErrorMessage,
  normalizeAudioMimeType,
  parseVoiceCommand,
  safeTrim,
  splitSpeechSentences,
  stripMarkdownForSpeech,
} from './voiceUtils';

test('detectLanguageMetadata auto-detects Bangla, Banglish, English, Hindi, Hinglish, Arabic, Urdu, and Japanese', () => {
  assert.equal(detectLanguageMetadata('আজকের আবহাওয়া কেমন থাকবে?').label, 'বাংলা');
  assert.equal(detectLanguageMetadata('আজকের আবহাওয়া কেমন থাকবে?').locale, 'bn-BD');

  const banglish = detectLanguageMetadata('Tumi kemon acho? Amr ekta kaj korte hobe.');
  assert.equal(banglish.label, 'Banglish');
  assert.equal(banglish.isRomanized, true);

  assert.equal(detectLanguageMetadata('Explain quantum computing simply').label, 'English');
  assert.equal(detectLanguageMetadata('आज का मौसम कैसा है?').label, 'हिन्दी');
  assert.equal(detectLanguageMetadata('Mera naam kya hai aur tum kaise ho?').label, 'Hinglish');
  assert.equal(detectLanguageMetadata('مرحبا كيف حالك اليوم؟').label, 'العربية');
  assert.equal(detectLanguageMetadata('آپ کیسے ہیں؟ مجھے مدد چاہیے').label, 'اردو');
  assert.equal(detectLanguageMetadata('こんにちは、元気ですか？').label, '日本語');
});

test('detectSpeechLocale selects appropriate TTS locale', () => {
  assert.equal(detectSpeechLocale('আমি তোমাকে সাহায্য করতে পারি।'), 'bn-BD');
  assert.equal(detectSpeechLocale('Here is your summary.'), 'en-US');
  assert.equal(detectSpeechLocale('आज का दिन अच्छा है।'), 'hi-IN');
});

test('normalizeAudioMimeType strips codec params and maps aliases safely', () => {
  assert.equal(normalizeAudioMimeType('audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(normalizeAudioMimeType('audio/mp4; codecs=mp4a.40.2'), 'audio/mp4');
  assert.equal(normalizeAudioMimeType('audio/x-wav'), 'audio/wav');
  assert.equal(normalizeAudioMimeType('application/octet-stream'), 'audio/webm');
  assert.equal(normalizeAudioMimeType(undefined), 'audio/webm');
});

test('evaluateVadFrame detects speech onset, ignores quiet ambient noise, and commits after silence pause', () => {
  let state = createInitialVadState();

  // Pure silence should not start or commit
  const silent = evaluateVadFrame(state, 0.01, 1000);
  assert.equal(silent.nextState.speechStarted, false);
  assert.equal(silent.shouldCommit, false);
  state = silent.nextState;

  // Speech starts at t=2000ms and continues to t=2800ms
  const onset = evaluateVadFrame(state, 0.14, 2000);
  assert.equal(onset.nextState.speechStarted, true);
  assert.equal(onset.shouldCommit, false);
  state = onset.nextState;

  const midSpeech = evaluateVadFrame(state, 0.16, 2800);
  assert.equal(midSpeech.shouldCommit, false);
  state = midSpeech.nextState;

  // Short pause (600ms) should not commit yet
  const shortPause = evaluateVadFrame(state, 0.01, 3400);
  assert.equal(shortPause.shouldCommit, false);
  state = shortPause.nextState;

  // Natural silence pause (>= 1350ms after lastVoiceAt=2800 -> t=4200) triggers commit
  const commit = evaluateVadFrame(state, 0.01, 4200);
  assert.equal(commit.shouldCommit, true);
  assert.equal(commit.shouldDiscard, false);
});

test('evaluateVadFrame discards tiny transient clicks shorter than minSpeechDuration', () => {
  let state = createInitialVadState();
  state = evaluateVadFrame(state, 0.055, 1000).nextState;
  const result = evaluateVadFrame(state, 0.005, 2500);
  assert.equal(result.shouldCommit, false);
  assert.equal(result.shouldDiscard, true);
});

test('parseVoiceCommand matches explicit voice control commands in English, Bangla, and Banglish without false positives', () => {
  assert.deepEqual(parseVoiceCommand('New chat'), { type: 'new_chat' });
  assert.deepEqual(parseVoiceCommand('নতুন চ্যাট'), { type: 'new_chat' });
  assert.deepEqual(parseVoiceCommand('End voice chat.'), { type: 'close_voice' });
  assert.deepEqual(parseVoiceCommand('Goodbye SostaAI'), { type: 'close_voice' });
  assert.deepEqual(parseVoiceCommand('voice bondho koro'), { type: 'close_voice' });
  assert.deepEqual(parseVoiceCommand('Stop'), { type: 'stop_speaking' });
  assert.deepEqual(parseVoiceCommand('থামো'), { type: 'stop_speaking' });

  // Normal prompts should NOT trigger commands
  assert.deepEqual(parseVoiceCommand('Can you help me build a new chat app in React?'), {
    type: 'none',
  });
  assert.deepEqual(parseVoiceCommand('Stop worrying and explain gravity to me'), {
    type: 'none',
  });
});

test('stripMarkdownForSpeech and splitSpeechSentences clean text across scripts', () => {
  const cleaned = stripMarkdownForSpeech('**Hello** `world`! Visit https://example.com\n```js\nconst x=1;\n```');
  assert.equal(cleaned.includes('**'), false);
  assert.equal(cleaned.includes('https://'), false);
  assert.equal(cleaned.includes('Code snippet omitted.'), true);

  const chunks = splitSpeechSentences('আমি ভালো আছি। তুমি কেমন আছো? How are you!');
  assert.equal(chunks.length, 3);
  assert.equal(formatRecordingDuration(65), '1:05');
  assert.equal(formatRecordingDuration(4), '0:04');
});

test('safeTrim and extractSafeTranscript never throw on undefined, empty, or HTML error payloads', () => {
  assert.equal(safeTrim(undefined), '');
  assert.equal(safeTrim(null), '');
  assert.equal(safeTrim(123), '');
  assert.equal(safeTrim('  hello  '), 'hello');

  // Non-JSON proxy/HTML fallback object without transcript field
  assert.deepEqual(extractSafeTranscript({ error: '<!doctype html><html></html>' }), {
    transcript: '',
    languageLabel: 'Auto',
  });
  assert.deepEqual(extractSafeTranscript(undefined, '  fallback speech  '), {
    transcript: 'fallback speech',
    languageLabel: 'Auto',
  });
  assert.deepEqual(
    extractSafeTranscript({ transcript: '  আমি ভালো আছি  ', languageLabel: 'বাংলা' }, 'backup'),
    {
      transcript: 'আমি ভালো আছি',
      languageLabel: 'বাংলা',
    }
  );
  assert.deepEqual(extractSafeTranscript({}, ''), {
    transcript: '',
    languageLabel: 'Auto',
  });
});

test('formatVoiceErrorMessage replaces raw JS TypeError or HTML proxy errors with clean copy', () => {
  assert.equal(
    formatVoiceErrorMessage(new TypeError("Cannot read properties of undefined (reading 'trim')")),
    'Unable to transcribe audio right now. Please try again.'
  );
  assert.equal(
    formatVoiceErrorMessage(new Error('Unexpected server response. Please refresh and try again.')),
    'Voice transcription service is reconnecting. Please refresh and try again.'
  );
  assert.equal(
    formatVoiceErrorMessage(new Error('API endpoint not found.')),
    'Voice transcription service is reconnecting. Please refresh and try again.'
  );
  assert.equal(
    formatVoiceErrorMessage(new Error('Microphone permission denied')),
    'Microphone permission denied'
  );
});
