// TrendScope Studio: idea -> script, title, hook, scenes, image prompts, voice, images, video, upload pack.
// Runs fully in the browser with the user's own Gemini API key (from Google AI Studio).
(() => {
const $ = id => document.getElementById(id);
const S = {
  get(k, d){ try { const v = localStorage.getItem('ts_' + k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem('ts_' + k, JSON.stringify(v)); } catch(e){} }
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const GAPI = 'https://generativelanguage.googleapis.com/v1beta/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tc = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s/3600), m = Math.floor(s%3600/60), x = s%60; return (h ? h + ':' + String(m).padStart(2,'0') : m) + ':' + String(x).padStart(2,'0'); };

// ---------- niche playbooks: how winning videos in each niche are built ----------
const PLAYBOOKS = {
  'Disaster documentary': {
    voice: 'Charon', style: 'serious, calm documentary narrator, low and steady, short pauses before key numbers',
    look: 'cinematic semi-realistic digital painting, muted desaturated palette with one warm accent, dramatic natural light, documentary composition, wide establishing shots mixed with close details (hands, instruments, clocks, maps), no text, no logos',
    rules: `Real events only. Every number, date and place must be real and widely documented; if unsure, say "about" or leave it out. Respect the victims: no gore, no mocking, no invented quotes from real people.
Structure that wins: (1) cold open in the middle of the moment of impact, 10-15 seconds, with one shocking number; (2) promise: what the viewer will understand by the end; (3) the normal day before; (4) the warning signs people missed; (5) the event minute by minute with timestamps; (6) the hidden detail most people never heard (the twist); (7) aftermath and what changed; (8) final line that ties back to the cold open.
Use concrete times ("At 2:46 PM..."), distances, heights, counts. One idea per sentence. Open a new question every 45-60 seconds.`
  },
  'Survival story (animated)': {
    voice: 'Puck', style: 'warm storyteller, second person, gentle tension, slightly faster when danger rises',
    look: 'cozy hand-drawn anime-style illustration, soft painterly backgrounds, warm window light against cold blue snow, consistent main characters, cinematic framing, no text, no logos, no franchise characters',
    rules: `Fiction told as "you" or as a small family/couple. Clear survival rules (food, heat, shelter, water) with real-sounding numbers (days, temperatures, supplies).
Structure that wins: (1) hook: the exact moment everything goes wrong; (2) day-counter chapters (Day 1, Day 3, Day 10...); (3) each chapter = one problem + one clever fix; (4) a stranger, animal or message raises the stakes at the middle; (5) cozy reward moments (warm food, fire, sleep) between dangers; (6) final day with a reveal and a warm ending.
Short sentences. Sensory detail. Every 40-60 seconds a new threat or a new question.`
  },
  'Fraud explained': {
    voice: 'Puck', style: 'clear friendly explainer, playful but precise, explains like to a 5-year-old',
    look: 'clean flat cartoon illustration, simple characters with big expressive faces, bright colors on dark background, props like money bags, documents, stamps, no real faces, no logos',
    rules: `Real cases only. People only charged are "alleged" and presumed innocent; convicted facts can be stated as facts. Numbers from indictments, court records or major outlets.
Structure: (1) hook with the biggest number and the most absurd detail; (2) who the person seemed to be; (3) the trick explained with a simple analogy (lemonade stand, piggy bank); (4) how it grew; (5) the crack that exposed it; (6) the fall; (7) where the money went and what happens now.`
  },
  'Money explained': {
    voice: 'Iapetus', style: 'trustworthy, calm, clear, like a smart friend explaining money',
    look: 'modern clean infographic illustration, soft gradients, simple icons, charts and calendars, everyday people silhouettes, no logos, no real faces',
    rules: `US audience. Facts only from official sources (IRS, SSA, CMS, Federal Register); say the date each change starts. No financial advice: explain, don't tell people what to buy.
Structure: (1) hook: what changes for YOUR money and when; (2) list of changes from biggest impact to smallest; (3) each change = what it is, who it hits, an example with real dollars, what to do to check; (4) a hidden one most people miss; (5) recap in one line each.`
  },
  'Folklore & horror': {
    voice: 'Algenib', style: 'low, slow, intimate storyteller voice, whispered tension, long pauses before reveals',
    look: 'dark atmospheric painted illustration, moonlight and lantern light, North African villages, narrow alleys, desert night, silhouettes, mist, no gore, no text, no logos',
    rules: `Present legends as legends ("people say", "the story goes"). No real people accused of anything. Cultural respect.
Structure: (1) hook: a rule or warning the viewer must not break; (2) the place and the people who tell it; (3) the first encounter; (4) the rules of the creature; (5) the most chilling version of the story; (6) where the legend comes from (history); (7) the ending line that makes the viewer check their door.`
  },
  'Custom': {voice: 'Kore', style: 'clear engaging narrator', look: 'cinematic digital illustration, consistent style, no text, no logos', rules: 'Follow the structure of the reference video. Accurate, specific, one idea per sentence.'}
};
const VOICES = ['Puck','Charon','Kore','Fenrir','Aoede','Iapetus','Algenib','Orus','Leda','Zephyr','Enceladus','Algieba','Despina','Erinome','Gacrux','Schedar','Sadachbia','Sulafat','Umbriel','Rasalgethi','Achernar','Achird','Alnilam','Autonoe','Callirrhoe','Laomedeia','Pulcherrima','Sadaltager','Vindemiatrix','Zubenelgenubi'];

// ---------- Gemini ----------
function gkey(){ const k = S.get('gkey', ''); if (!k) throw new Error('No Gemini key yet. Open Settings and add your Gemini key from Google AI Studio.'); return k; }
async function gfetch(path, body, tries = 3){
  for (let t = 0; t < tries; t++) {
    const r = await fetch(GAPI + path + (path.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(gkey()), body ? {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {});
    const j = await r.json().catch(() => ({}));
    if (r.ok) return j;
    const msg = j.error?.message || ('Gemini error ' + r.status);
    if ((r.status === 429 || r.status >= 500) && t < tries - 1) { await sleep(5000 * (t + 1)); continue; }
    if (r.status === 429) throw new Error('Gemini limit reached for now (free tier limits). Wait a minute, or use the manual way for this step. Details: ' + msg);
    throw new Error(msg);
  }
}
let MODELS = S.get('gmodels', null);
async function loadModels(){
  const j = await gfetch('models?pageSize=200');
  const all = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name);
  const pick = (re, not) => all.filter(n => re.test(n) && !(not && not.test(n)));
  MODELS = {
    text: pick(/gemini.*(pro|flash)/i, /tts|image|live|audio|embed|thinking-exp|learnlm/i),
    tts: pick(/tts/i),
    image: pick(/image/i, /tts/i)
  };
  S.set('gmodels', MODELS); fillModelSelects(); return MODELS;
}
function fillModelSelects(){
  const m = MODELS || {text: [], tts: [], image: []}, cur = S.get('gpick', {});
  const best = (list, prefs) => { for (const p of prefs) { const f = list.find(n => p.test(n)); if (f) return f; } return list[0] || ''; };
  const def = {text: best(m.text, [/gemini-3\.[5-9]-flash$/i, /flash-latest/i, /flash(?!-lite)/i, /pro/i]), tts: best(m.tts, [/flash.*tts/i, /tts/i]), image: best(m.image, [/flash.*image/i, /image/i])};
  for (const k of ['text', 'tts', 'image']) {
    const el = $('gm_' + k); if (!el) continue;
    el.innerHTML = (m[k].length ? m[k] : ['(press Test key)']).map(n => '<option value="' + esc(n) + '">' + esc(n.replace('models/', '')) + '</option>').join('');
    el.value = cur[k] && m[k].includes(cur[k]) ? cur[k] : def[k];
  }
}
const model = k => { const v = $('gm_' + k)?.value; if (!v || v.startsWith('(')) throw new Error('No ' + k + ' model available for this key. Press Test key in Settings.'); return v; };
async function gText(prompt, sys, json = true, parts){
  const body = {contents: [{role: 'user', parts: [...(parts || []), {text: prompt}]}], generationConfig: {temperature: .9, ...(json ? {responseMimeType: 'application/json'} : {})}};
  if (sys) body.systemInstruction = {parts: [{text: sys}]};
  // try the chosen model, then other text models if Google says it is overloaded or unavailable
  const first = model('text'), others = (MODELS?.text || []).filter(n => n !== first && /flash/i.test(n) && !/lite/i.test(n)).slice(0, 3);
  let j, lastErr;
  for (const m of [first, ...others]) {
    try { j = await gfetch(m + ':generateContent', body); if (m !== first) setSt('Main model busy, used ' + m.replace('models/', '') + ' instead.', 'w'); break; }
    catch (e) { lastErr = e; if (!/demand|overloaded|unavailable|no longer available|503|500|not found|not supported/i.test(e.message)) throw e; }
  }
  if (!j) throw lastErr;
  const txt = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  if (!json) return txt;
  try { return JSON.parse(txt.replace(/^```json\s*|```\s*$/g, '')); } catch (e) { throw new Error('Gemini returned an answer that is not valid JSON. Press the button again.'); }
}
async function gTTS(text, voice, style){
  const body = {contents: [{parts: [{text: (style ? 'Read this in a ' + style + ' tone:\n\n' : '') + text}]}],
    generationConfig: {responseModalities: ['AUDIO'], speechConfig: {voiceConfig: {prebuiltVoiceConfig: {voiceName: voice}}}}};
  const j = await gfetch(model('tts') + ':generateContent', body);
  const part = (j.candidates?.[0]?.content?.parts || []).find(p => p.inlineData);
  if (!part) throw new Error('No audio came back for this part.');
  const rate = +((part.inlineData.mimeType || '').match(/rate=(\d+)/)?.[1] || 24000);
  const bin = atob(part.inlineData.data), pcm = new Int16Array(bin.length / 2);
  for (let i = 0; i < pcm.length; i++) pcm[i] = (bin.charCodeAt(i*2) | (bin.charCodeAt(i*2+1) << 8)) << 16 >> 16;
  return {pcm, rate};
}
async function gImage(prompt){
  const body = {contents: [{parts: [{text: prompt}]}], generationConfig: {responseModalities: ['IMAGE', 'TEXT'], imageConfig: {aspectRatio: '16:9'}}};
  const j = await gfetch(model('image') + ':generateContent', body);
  const part = (j.candidates?.[0]?.content?.parts || []).find(p => p.inlineData);
  if (!part) throw new Error('No image came back (the prompt may have been blocked).');
  return 'data:' + (part.inlineData.mimeType || 'image/png') + ';base64,' + part.inlineData.data;
}

// ---------- small IndexedDB store so the voice survives a page refresh ----------
const idb = (() => { let db; const open = () => db || (db = new Promise((res, rej) => { const r = indexedDB.open('trendscope', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const tx = async (mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction('kv', mode), st = t.objectStore('kv'), q = fn(st); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
  return {get: k => tx('readonly', st => st.get(k)).catch(() => null), set: (k, v) => tx('readwrite', st => st.put(v, k)).catch(() => null), del: k => tx('readwrite', st => st.delete(k)).catch(() => null)}; })();
async function saveAudio(){ if (AUDIO) await idb.set('audio', {pcm: AUDIO.pcm, rate: AUDIO.rate, sceneTimes: AUDIO.sceneTimes, created: P.created}); }
async function restoreAudio(){ const a = await idb.get('audio'); if (a && a.created === P.created && a.pcm) { AUDIO = {pcm: a.pcm, rate: a.rate, sceneTimes: a.sceneTimes}; $('st_audio').src = URL.createObjectURL(wav(a.pcm, a.rate)); renderTimes(); } }

// ---------- project state ----------
let P = S.get('studio', null) || {};
let AUDIO = null;      // {pcm Int16Array, rate, sceneTimes:[{start,end}]}
let IMAGES = [];       // dataURL or objectURL per scene
const saveP = () => { const {..._p} = P; S.set('studio', _p); };

function pb(){ return PLAYBOOKS[$('st_niche').value] || PLAYBOOKS.Custom; }
function setSt(t, cls){ $('st_status').innerHTML = cls ? '<span class="pill ' + cls + '">' + esc(t) + '</span>' : esc(t); }
function step(i){ document.querySelectorAll('#st_steps span').forEach((s, k) => s.className = k < i ? 'done' : k === i ? 'on' : ''); }

function seed(d){
  if (d.niche && PLAYBOOKS[d.niche]) $('st_niche').value = d.niche;
  if (d.idea) $('st_idea').value = d.idea;
  if (d.ref) $('st_ref').value = d.ref;
  if (d.refTitle) $('st_refinfo').textContent = 'Reference: ' + d.refTitle;
  onNiche(true);
}
function onNiche(keepVoice){
  const p = pb(); if (!keepVoice || !$('st_voice').value) $('st_voice').value = p.voice;
  $('st_look').value = p.look; $('st_vstyle').value = p.style;
}

// ---------- 1. write everything ----------
function masterPrompt(refNotes){
  const p = pb(), mins = +$('st_len').value, sec = +$('st_sec').value, words = Math.round(mins * 150), nScenes = Math.round(mins * 60 / sec);
  return {
    sys: `You are the head writer of a fast-growing faceless YouTube channel. You write videos that keep viewers to the end: every line earns the next one. You never invent facts about real events or real people. You write in natural spoken ${$('st_lang').value}, short sentences, no filler, no "in this video", no "smash the like button", no channel intro.`,
    user: `NICHE: ${$('st_niche').value}
IDEA / ANGLE: ${$('st_idea').value.trim()}
TARGET LENGTH: about ${mins} minutes = about ${words} spoken words.
SCENES: split the narration into about ${nScenes} scenes of about ${sec} seconds each (about ${Math.round(sec * 2.5)} spoken words per scene). One image per scene.

${$('st_channel').value.trim() ? 'CHANNEL NAME: ' + $('st_channel').value.trim() + '. Add ONE short, natural subscribe line that names the channel, once, around 60-75% of the video or in the last scene, never in the first 30 seconds. Put its scene number in "subscribe_scene".\n' : ''}${$('st_notes').value.trim() ? 'CREATOR NOTES (follow these first; when they conflict with the playbook, the notes win: music, sound effects, captions, tone, what to say or avoid):\n' + $('st_notes').value.trim() + '\n\n' : ''}NICHE PLAYBOOK (follow it):
${p.rules}

${refNotes ? 'REFERENCE VIDEO ANALYSIS (copy its structure, pacing and hook mechanics, never its words):\n' + refNotes + '\n' : ''}
VISUAL STYLE for every image (repeat these style words inside every image prompt so all images match): ${$('st_look').value}

SOUND DESIGN: for each scene pick "sfx" from: none, whoosh, impact, boom, riser, rumble, water, wind, heartbeat, tick, cash, glitch, sting. impact or boom on shocking numbers and big moments, riser on the reveal scene (it builds up and lands at the start of that scene), whoosh on chapter changes, ambience (water, wind, rumble) when the scene shows it, heartbeat or sting for fear, tick for countdowns, cash for money, glitch for tech. About 1 scene in 3 gets one; never the same effect twice in a row; "none" for the rest. Also pick one "music_mood" for the whole video from: dark_tension, epic_sad, mystery, horror, upbeat, calm_warm, and one "caption_style" from: doc (documentary subtitle line), pop (big words, shorts style), karaoke (highlighted word), box (clean boxed line), horror (slow word reveal). If the creator notes ask for a music, sound or caption style, use it. Else, if the reference analysis describes its music, sound effects or captions, match them; otherwise fit the niche and the tone of the script.

IMAGE PROMPT RULES: each prompt describes exactly what the narration of that scene talks about, in one rich sentence of 25-45 words: subject, action, setting, time of day, camera angle, lighting, mood, then the style words. Keep recurring characters identical (same age, clothes, hair) by reusing their description from the "characters" list. No text or letters in images, no logos, no real identifiable faces of real people, no gore.

Return JSON only, with this exact shape:
{
 "titles": [5 title options, under 60 characters, curiosity + concrete detail, no clickbait lies],
 "best_title": "the strongest one",
 "hooks": [3 alternative first lines],
 "thumbnail_text": [3 options of 2-4 words],
 "thumbnail_prompts": [2 different image prompts for a 16:9 thumbnail: one clear subject on the right two thirds, strong contrast, emotion, the left third simple and dark for big text, same style, no text in the image],
 "characters": [{"name": "", "look": "fixed visual description"}],
 "sections": [{"title": "chapter title", "first_scene": 1}],
 "music_mood": "one of the moods",
 "caption_style": "one of the caption styles",
 "subscribe_scene": 0,
 "scenes": [{"n": 1, "text": "exact narration for this scene", "prompt": "image prompt", "sfx": "none"}],
 "description": "YouTube description: 2 strong lines, then 3-4 lines summary, then sources line if real events, no chapters (added later)",
 "tags": [15 search tags],
 "hashtags": [3 hashtags],
 "facts_to_check": ["every number/date/name the creator should double-check before publishing"]
}`
  };
}
async function analyzeRef(url){
  const vid = (url.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/) || [])[1];
  if (!vid) return '';
  const prompt = 'Analyze this YouTube video as a retention expert. In under 250 words give: 1) the exact hook mechanics of the first 15 seconds, 2) the structure as a list of beats with rough timestamps, 3) pacing (sentence length, how often a new question opens), 4) narration tone, 5) visual style of the images, 6) why it got so many views for a small channel, 7) music: mood and where it rises or drops, 8) sound effects: which kinds and where, 9) on-screen captions: none, a subtitle line, big words one by one, a highlighted word, or a box. Do not quote more than 10 words.';
  return await gText(prompt, null, false, [{fileData: {fileUri: 'https://www.youtube.com/watch?v=' + vid, mimeType: 'video/*'}}]);
}
async function writeAll(){
  if (!$('st_idea').value.trim()) { setSt('Write the idea or angle first (or press "Make this video" on an idea in Find ideas).', 'b'); return; }
  const b = $('st_write'); b.disabled = true;
  try {
    step(0); let refNotes = '';
    if ($('st_ref').value.trim() && $('st_useRef').checked) {
      setSt('Gemini is watching the reference video…');
      try { refNotes = await analyzeRef($('st_ref').value.trim()); } catch (e) { setSt('Could not watch the reference (' + e.message + '). Writing without it…', 'w'); await sleep(1500); }
    }
    step(1); setSt('Writing title, hook, script and image prompts…');
    const mp = masterPrompt(refNotes), out = await gText(mp.user, mp.sys, true);
    if (!out.scenes?.length) throw new Error('Gemini did not return scenes. Press again.');
    out.scenes = out.scenes.map((s, i) => ({n: i + 1, text: String(s.text || '').trim(), prompt: String(s.prompt || '').trim(), sfx: String(s.sfx || '').toLowerCase().trim()})).filter(s => s.text);
    P = {...out, refNotes, niche: $('st_niche').value, idea: $('st_idea').value.trim(), ref: $('st_ref').value.trim(), voice: $('st_voice').value, vstyle: $('st_vstyle').value, look: $('st_look').value, sec: +$('st_sec').value, created: Date.now()};
    saveP(); AUDIO = null; MIXBUF = null; IMAGES = []; idb.del('audio'); renderP(); step(2);
    setSt('Done: ' + P.scenes.length + ' scenes. Check the facts list, then make the voice.', 'g');
  } catch (e) { setSt(e.message, 'b'); }
  b.disabled = false;
}

// ---------- 2. voice ----------
function chunks(){
  const out = []; let cur = {from: 0, to: -1, words: 0};
  P.scenes.forEach((s, i) => { const w = s.text.split(/\s+/).length; if (cur.words + w > (P.chunkWords || 90) && cur.to >= cur.from) { out.push(cur); cur = {from: i, to: i - 1, words: 0}; } cur.to = i; cur.words += w; });
  if (cur.to >= cur.from) out.push(cur); return out;
}
async function makeVoice(){
  if (!P.scenes) { setSt('Write the script first.', 'b'); return; }
  const b = $('st_voiceBtn'); b.disabled = true; step(2);
  try {
    const cs = chunks(), parts = [], times = []; let t = 0, rate = 24000;
    for (let i = 0; i < cs.length; i++) {
      setSt('Recording voice part ' + (i+1) + '/' + cs.length + '…');
      const sc = P.scenes.slice(cs[i].from, cs[i].to + 1), txt = sc.map(s => s.text).join(' ');
      const a = await gTTS(txt, $('st_voice').value, $('st_vstyle').value); rate = a.rate; parts.push(a.pcm);
      const d = a.pcm.length / rate, tot = sc.reduce((s, x) => s + x.text.length, 0); let tt = t;
      sc.forEach(x => { const dd = d * x.text.length / tot; times.push({start: tt, end: tt + dd}); tt += dd; });
      t += d + .25; parts.push(new Int16Array(Math.round(.25 * rate)));
    }
    const pcm = new Int16Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; parts.forEach(p => { pcm.set(p, o); o += p.length; });
    AUDIO = {pcm, rate, sceneTimes: times}; P.sceneTimes = times; P.duration = pcm.length / rate; saveP(); saveAudio();
    $('st_audio').src = URL.createObjectURL(wav(pcm, rate)); renderTimes(); renderUpload(); renderKit(); step(3);
    MIXBUF = null; setSt('Voice ready: ' + tc(P.duration) + '. Listen, then make the images.', 'g'); maybeAuto();
  } catch (e) { setSt(e.message + ' You can also upload your own voice file below.', 'b'); }
  b.disabled = false;
}
function wav(pcm, rate){
  const b = new ArrayBuffer(44 + pcm.length * 2), v = new DataView(b), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  new Int16Array(b, 44).set(pcm); return new Blob([b], {type: 'audio/wav'});
}
async function uploadVoice(file){
  if (!P.scenes) { setSt('Write the script first, so the voice can be matched to the scenes.', 'b'); return; }
  const ctx = new (window.AudioContext || window.webkitAudioContext)(), buf = await ctx.decodeAudioData(await file.arrayBuffer());
  const ch = buf.getChannelData(0), rate = buf.sampleRate, pcm = new Int16Array(ch.length);
  for (let i = 0; i < ch.length; i++) pcm[i] = Math.max(-1, Math.min(1, ch[i])) * 32767;
  const tot = P.scenes.reduce((s, x) => s + x.text.length, 0), d = ch.length / rate; let t = 0;
  const times = P.scenes.map(x => { const dd = d * x.text.length / tot, r = {start: t, end: t + dd}; t += dd; return r; });
  AUDIO = {pcm, rate, sceneTimes: times}; P.sceneTimes = times; P.duration = d; saveP(); saveAudio();
  $('st_audio').src = URL.createObjectURL(file); renderTimes(); renderUpload(); step(3);
  setSt('Your voice is loaded (' + tc(d) + '). Scene times are estimated from the text length.', 'g');
}

// ---------- 3. images ----------
async function makeImages(onlyMissing){
  if (!P.scenes) { setSt('Write the script first.', 'b'); return; }
  const b = $('st_imgBtn'); b.disabled = true; step(3); let fails = 0;
  for (let i = 0; i < P.scenes.length; i++) {
    if (onlyMissing && IMAGES[i]) continue;
    setSt('Making image ' + (i+1) + '/' + P.scenes.length + '…');
    try { IMAGES[i] = await gImage(P.scenes[i].prompt + '. 16:9 frame.'); paintThumb(i); }
    catch (e) { fails++; if (/limit|quota|billing|429|not available|not supported/i.test(e.message)) {
      const noFree = /limit: 0|billing/i.test(e.message);
      setSt(noFree ? 'Google gives no free image quota on this key: images through the API need billing turned on in AI Studio (about $0.04 per image). Free way: press "Copy all prompts", make the images in Flow, save them as 001, 002… and upload them here.' : 'Image limit reached at image ' + (i+1) + '. Wait a minute and press "Retry missing", or use the Flow way.', 'b'); b.disabled = false; return; } }
  }
  b.disabled = false; step(4);
  setSt(fails ? fails + ' image(s) failed. Press "Retry missing" or upload them by hand.' : 'All images ready. Build the video.', fails ? 'w' : 'g');
}
async function uploadImages(files){
  if (!P.scenes) { setSt('Write the script first.', 'b'); return; }
  const all = [...files].filter(f => /^image\//.test(f.type));
  if (!all.length) return;
  // Files named 001, 002… go straight to that scene.
  const num = f => { const m = f.name.match(/^(\d{1,3})(?!\d)/) || f.name.match(/(?:^|[^\d])(\d{1,3})\.(?:png|jpe?g|webp)$/i); return m ? +m[1] : NaN; };
  const thumbNamed = all.filter(f => /thumb/i.test(f.name)); thumbNamed.forEach((f, k) => { const i = /(^|[^a-z])b([^a-z]|$)/i.test(f.name.replace(/thumb(nail)?/i, '')) ? 1 : /(^|[^a-z])a([^a-z]|$)/i.test(f.name.replace(/thumb(nail)?/i, '')) ? 0 : k % 2; THUMBS[i] = URL.createObjectURL(f); drawThumb(i); });
  const named = all.filter(f => !thumbNamed.includes(f) && /^\d{1,3}[^\d]/.test(f.name) && num(f) >= 1 && num(f) <= P.scenes.length), rest = all.filter(f => !named.includes(f) && !thumbNamed.includes(f));
  named.forEach(f => { const idx = num(f) - 1; IMAGES[idx] = URL.createObjectURL(f); paintThumb(idx); });
  if (rest.length) {
    let placed = false;
    if (S.get('gkey', '')) { try { await autoMatch(rest); placed = true; } catch (e) { setSt('Auto-placing failed (' + e.message + '). Placing in download order instead.', 'w'); await sleep(1500); } }
    if (!placed) rest.sort((a, b) => a.lastModified - b.lastModified).forEach(f => { const idx = freeSlot(); if (idx >= 0) { IMAGES[idx] = URL.createObjectURL(f); paintThumb(idx); } else { const t = THUMBS[0] ? THUMBS[1] ? -1 : 1 : 0; if (t >= 0) { THUMBS[t] = URL.createObjectURL(f); drawThumb(t); } } });
  }
  const have = P.scenes.filter((s, i) => IMAGES[i]).length, th = THUMBS.filter(Boolean).length; step(have === P.scenes.length ? 4 : 3);
  setSt(have + '/' + P.scenes.length + ' images placed' + (th ? ' + ' + th + ' thumbnail' + (th > 1 ? 's' : '') : '') + '. Check the scenes below; to swap one, upload it again named with its number (e.g. 007.png).', have === P.scenes.length ? 'g' : 'w');
  if (have === P.scenes.length && $('st_auto').checked) { if (AUDIO) { await sleep(1500); maybeAuto(); } else setSt('All ' + have + ' images placed. Make the voice: the video then builds by itself.', 'g'); }
}
async function filesFromDrop(dt){
  const out = [], walk = entry => new Promise(res => {
    if (entry.isFile) entry.file(f => { out.push(f); res(); }, () => res());
    else if (entry.isDirectory) { const r = entry.createReader(), all = []; const read = () => r.readEntries(async es => { if (!es.length) { for (const x of all) await walk(x); res(); } else { all.push(...es); read(); } }, () => res()); read(); }
    else res(); });
  const entries = [...(dt.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  if (entries.length) { for (const en of entries) await walk(en); return out; }
  return [...(dt.files || [])];
}
function freeSlot(){ for (let k = 0; k < P.scenes.length; k++) if (!IMAGES[k]) return k; return -1; }
function shrink(file, max = 384){
  return new Promise((res, rej) => { const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => { const r = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * r); c.height = Math.round(im.height * r);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res({url: u, b64: c.toDataURL('image/jpeg', .7).split(',')[1]}); };
    im.onerror = rej; im.src = u; });
}
function sceneBriefs(){
  // remove the style words shared by every prompt, keep what each scene shows
  const ps = P.scenes.map(s => s.prompt); let suf = ps[0] || '';
  for (const p of ps) { while (suf && !p.endsWith(suf)) suf = suf.slice(suf.indexOf(',') + 1 || suf.length).trimStart(); }
  return ps.map((p, i) => (i + 1) + ': ' + (suf && suf.length > 20 ? p.slice(0, p.length - suf.length) : p).replace(/[,\s]+$/, '').slice(0, 160));
}
async function autoMatch(files){
  const N = P.scenes.length, tps = (P.thumbnail_prompts || []).slice(0, 2), briefs = sceneBriefs().concat(tps.map((t, k) => (N + k + 1) + ': THUMBNAIL ' + 'AB'[k] + ' (big single subject, empty left side): ' + t.slice(0, 140))).join('\n'), imgs = [];
  for (let i = 0; i < files.length; i++) { setSt('Reading image ' + (i + 1) + '/' + files.length + '…'); imgs.push(await shrink(files[i])); }
  const cands = [];
  for (let b = 0; b < imgs.length; b += 6) {
    const batch = imgs.slice(b, b + 6);
    setSt('Gemini is matching images ' + (b + 1) + '–' + (b + batch.length) + ' of ' + imgs.length + ' to the scenes…');
    const parts = batch.flatMap((x, k) => [{text: 'IMAGE ' + (k + 1) + ':'}, {inlineData: {mimeType: 'image/jpeg', data: x.b64}}]);
    const out = await gText('These are the scenes of a video (number: what the image should show):\n' + briefs + '\n\nFor each of the ' + batch.length + ' images above, in order, give the 3 scene numbers it fits best, best first. Return JSON only: {"matches": [[best, second, third], ...]} with exactly ' + batch.length + ' lists.', null, true, parts);
    const m = out.matches || [];
    batch.forEach((x, k) => cands.push({url: x.url, c: (m[k] || []).map(Number).filter(n => n >= 1 && n <= N + tps.length)}));
  }
  // give each scene at most one image: first choices first, then second, then third
  const left = [...cands];
  const put = (n, url) => { if (n > N) { const t = n - N - 1; if (THUMBS[t]) return false; THUMBS[t] = url; drawThumb(t); return true; } if (IMAGES[n - 1]) return false; IMAGES[n - 1] = url; paintThumb(n - 1); return true; };
  for (let r = 0; r < 3; r++) for (const x of [...left]) { const n = x.c[r]; if (n && put(n, x.url)) left.splice(left.indexOf(x), 1); }
  left.forEach(x => { const idx = freeSlot(); if (idx >= 0) put(idx + 1, x.url); else if (!THUMBS[0]) put(N + 1, x.url); else if (!THUMBS[1]) put(N + 2, x.url); });
}
function paintThumb(i){ const el = document.querySelector('#st_scenes [data-i="' + i + '"] .simg'); if (el) el.innerHTML = '<img src="' + IMAGES[i] + '" alt="">'; }

// ---------- sound: music bed + sound effects, made in the browser (no files, no copyright claims) ----------
const MOODS = {
  dark_tension: {label: 'Dark tension', root: 45, prog: [[0,3,7],[-4,0,3],[-7,-4,0],[-5,-2,2]], bar: 8, cut: 700, pulse: 60, bells: 0},
  epic_sad:     {label: 'Epic & sad', root: 50, prog: [[0,3,7],[-4,0,3],[3,7,10],[-2,2,5]], bar: 6, cut: 1400, pulse: 0, bells: .3},
  mystery:      {label: 'Mystery', root: 52, prog: [[0,3,7],[1,5,8],[0,3,7],[-2,1,5]], bar: 8, cut: 900, pulse: 0, bells: .5},
  horror:       {label: 'Horror', root: 40, prog: [[0,1,6],[0,3,6],[-1,0,6],[0,1,7]], bar: 10, cut: 500, pulse: 45, bells: .2},
  upbeat:       {label: 'Upbeat & light', root: 48, prog: [[0,4,7],[7,11,14],[9,12,16],[5,9,12]], bar: 4, cut: 2200, pulse: 100, bells: 1},
  calm_warm:    {label: 'Calm & warm', root: 53, prog: [[0,4,7],[-3,0,4],[5,9,12],[7,11,14]], bar: 6, cut: 1600, pulse: 0, bells: .6}
};
const NICHE_MOOD = {'Disaster documentary': 'dark_tension', 'Survival story (animated)': 'epic_sad', 'Fraud explained': 'mystery', 'Money explained': 'calm_warm', 'Folklore & horror': 'horror', 'Custom': 'mystery'};
const SFX = ['whoosh','impact','boom','riser','rumble','water','wind','heartbeat','tick','cash','glitch','sting'];
let MUSIC = null, MIXBUF = null;   // MUSIC = {name, data ArrayBuffer} from the user's own file
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function noiseBuf(c){ if (c._nb) return c._nb; const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0), r = rng(7); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; return c._nb = b; }
function noise(c, t, dur){ const n = c.createBufferSource(); n.buffer = noiseBuf(c); n.loop = true; n.start(Math.max(0, t), (t * 7.3) % 1.5); n.stop(Math.max(0, t) + dur); return n; }
function osc(c, type, f, t, dur){ const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, Math.max(0, t)); o.start(Math.max(0, t)); o.stop(Math.max(0, t) + dur); return o; }
function env(c, t, a, hold, r, peak){ const g = c.createGain(); t = Math.max(0, t); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(.0001, t + a + hold + r); return g; }
function filt(c, type, f, q){ const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; return b; }
const FX = {
  whoosh(c, o, t){ t -= .4; const n = noise(c, t, 1), bp = filt(c, 'bandpass', 250, 1.2); bp.frequency.setValueAtTime(250, Math.max(0, t)); bp.frequency.exponentialRampToValueAtTime(2800, t + .45); bp.frequency.exponentialRampToValueAtTime(500, t + .95); n.connect(bp).connect(env(c, t, .35, 0, .55, .9)).connect(o); },
  impact(c, o, t){ const s = osc(c, 'sine', 120, t, 1.4); s.frequency.exponentialRampToValueAtTime(38, t + .6); s.connect(env(c, t, .005, 0, 1.2, .9)).connect(o); noise(c, t, .7).connect(filt(c, 'lowpass', 1400)).connect(env(c, t, .002, 0, .4, .7)).connect(o); },
  boom(c, o, t){ const s = osc(c, 'sine', 75, t, 3); s.frequency.exponentialRampToValueAtTime(26, t + 1.6); s.connect(env(c, t, .01, .1, 2.2, 1)).connect(o); noise(c, t, 2).connect(filt(c, 'lowpass', 300)).connect(env(c, t, .01, 0, 1.6, .8)).connect(o); },
  riser(c, o, t){ const t0 = t - 1.7, s = osc(c, 'sawtooth', 160, t0, 1.75), lp = filt(c, 'lowpass', 2500); s.frequency.exponentialRampToValueAtTime(1300, t); const g = c.createGain(); g.gain.setValueAtTime(0, Math.max(0, t0)); g.gain.linearRampToValueAtTime(.12, t); g.gain.linearRampToValueAtTime(0, t + .04); s.connect(lp).connect(g).connect(o);
    const n = noise(c, t0, 1.75), hp = filt(c, 'highpass', 400); hp.frequency.setValueAtTime(400, Math.max(0, t0)); hp.frequency.exponentialRampToValueAtTime(6000, t); const g2 = c.createGain(); g2.gain.setValueAtTime(0, Math.max(0, t0)); g2.gain.linearRampToValueAtTime(.35, t); g2.gain.linearRampToValueAtTime(0, t + .04); n.connect(hp).connect(g2).connect(o); FX.impact(c, o, t); },
  rumble(c, o, t, len){ const d = Math.min(4, Math.max(2, len)), n = noise(c, t, d + 1), g = env(c, t, .5, d - 1.2, 1, 1.1), tr = c.createGain(), l = osc(c, 'sine', 7, t, d + 1), lg = c.createGain(); lg.gain.value = .35; tr.gain.value = .65; l.connect(lg).connect(tr.gain); n.connect(filt(c, 'lowpass', 110, .7)).connect(tr).connect(g).connect(o); },
  water(c, o, t, len){ const d = Math.min(4, Math.max(2, len)), n = noise(c, t, d + 1), wv = c.createGain(), l = osc(c, 'sine', .45, t, d + 1), lg = c.createGain(); lg.gain.value = .45; wv.gain.value = .55; l.connect(lg).connect(wv.gain); n.connect(filt(c, 'bandpass', 520, .7)).connect(wv).connect(env(c, t, .7, d - 1.4, .8, .7)).connect(o); },
  wind(c, o, t, len){ const d = Math.min(4.5, Math.max(2.5, len)), n = noise(c, t, d + 1), bp = filt(c, 'bandpass', 650, 3), l = osc(c, 'sine', .3, t, d + 1), lg = c.createGain(); lg.gain.value = 260; l.connect(lg).connect(bp.frequency); n.connect(bp).connect(env(c, t, 1, d - 2, 1, .55)).connect(o); },
  heartbeat(c, o, t){ for (let k = 0; k < 3; k++) [0, .22].forEach((x, j) => { const tt = t + k * .85 + x, s = osc(c, 'sine', 62, tt, .4); s.frequency.exponentialRampToValueAtTime(38, tt + .18); s.connect(env(c, tt, .005, 0, .2, j ? .55 : .9)).connect(o); }); },
  tick(c, o, t){ for (let k = 0; k < 6; k++) { const tt = t + k * .5; osc(c, 'square', k % 2 ? 1500 : 1900, tt, .05).connect(filt(c, 'highpass', 1200)).connect(env(c, tt, .001, 0, .03, .18)).connect(o); } },
  cash(c, o, t){ noise(c, t, .1).connect(filt(c, 'bandpass', 5000, 2)).connect(env(c, t, .001, 0, .05, .5)).connect(o); [1318, 1975, 2637].forEach(f => osc(c, 'sine', f, t + .08, 1).connect(env(c, t + .08, .003, 0, .8, .14)).connect(o)); },
  click(c, o, t){ osc(c, 'sine', 1800, t, .08).connect(env(c, t, .001, 0, .05, .35)).connect(o); osc(c, 'sine', 900, t + 1.2, .08).connect(env(c, t + 1.2, .001, 0, .06, .3)).connect(o); },
  glitch(c, o, t){ const r = rng(Math.round(t * 100)); for (let k = 0; k < 9; k++) { const tt = t + k * .055, d = .02 + r() * .04; osc(c, 'square', 200 + r() * 1400, tt, d + .01).connect(env(c, tt, .001, d * .6, .01, .12)).connect(o); } },
  sting(c, o, t){ const lp = filt(c, 'lowpass', 300); lp.frequency.setValueAtTime(300, Math.max(0, t)); lp.frequency.exponentialRampToValueAtTime(3000, t + 1.2); const g = c.createGain(); g.gain.setValueAtTime(0, Math.max(0, t)); g.gain.linearRampToValueAtTime(.16, t + 1.2); g.gain.linearRampToValueAtTime(0, t + 2.8); lp.connect(g).connect(o); [220, 233.1, 311.1, 466.2].forEach(f => osc(c, 'sawtooth', f, t, 3).connect(lp)); }
};
function guessSfx(s, i, n, mood){
  const x = s.text.toLowerCase();
  if (i === 0) return /explo|blast|bomb/.test(x) ? 'boom' : 'impact';
  if (/explo|blast|bomb|crash|collapsed|destroy/.test(x)) return 'boom';
  if (/quake|shook|shak|tremor|rumbl|collaps|crumbl/.test(x)) return 'rumble';
  if (/wave|flood|ocean|sea\b|water|tsunami|river|rain|drown/.test(x)) return 'water';
  if (/wind|storm|snow|blizzard|freez|cold|hurricane/.test(x)) return 'wind';
  if (/\$|billion|million|dollar|cash|paid|money|profit|bank/.test(x)) return mood === 'dark_tension' || mood === 'horror' ? 'impact' : 'cash';
  if (/heart|fear|scream|whisper|silence|breath|footstep/.test(x)) return 'heartbeat';
  if (/clock|countdown|seconds|minute later|tick/.test(x)) return 'tick';
  if (/hack|computer|data|online|code|glitch/.test(x)) return 'glitch';
  if (/but |then |suddenly|until|nobody|never|truth|secret|real reason/.test(x) && i % 2) return 'riser';
  if (/\d/.test(x) && x.split(/\s+/).length < 16) return 'impact';
  return i % 3 === 0 && i < n - 1 ? 'whoosh' : 'none';
}
function soundPlan(){
  const T = AUDIO.sceneTimes, mood = currentMood(), plan = []; let last = '';
  P.scenes.forEach((s, i) => {
    let fx = SFX.includes(s.sfx) || s.sfx === 'none' ? s.sfx : guessSfx(s, i, P.scenes.length, mood);
    if (fx === last && fx !== 'none') fx = 'whoosh';
    if (fx === 'whoosh' && last && last !== 'none' && last !== 'whoosh') fx = 'none';
    if (fx && fx !== 'none' && T[i]) plan.push({i, fx, t: T[i].start, len: T[i].end - T[i].start});
    last = fx || 'none';
  });
  return plan;
}
function currentMood(){ const m = $('st_music').value; return MOODS[m] ? m : MOODS[P.music_mood] ? P.music_mood : NICHE_MOOD[P.niche] || 'mystery'; }
function musicBed(c, out, dur, key){
  const M = MOODS[key], r = rng(dur * 1000 | 0);
  for (let k = 0, t0 = 0; t0 < dur; k++, t0 += M.bar) {
    const ch = M.prog[k % M.prog.length], lp = filt(c, 'lowpass', M.cut, .5), g = c.createGain(), end = Math.min(dur + 1, t0 + M.bar);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(1, t0 + Math.min(2.5, M.bar * .35)); g.gain.setValueAtTime(1, end); g.gain.linearRampToValueAtTime(0, end + 1.6);
    lp.connect(g).connect(out);
    ch.forEach(iv => [-7, 7].forEach(cents => { const o = osc(c, 'sawtooth', hz(M.root + iv + 12), t0, end - t0 + 1.7); o.detune.value = cents; const og = c.createGain(); og.gain.value = .045; o.connect(og).connect(lp); }));
    const sub = osc(c, 'sine', hz(M.root + ch[0] - 12), t0, end - t0 + 1.7), sg = c.createGain(); sg.gain.value = .16; sub.connect(sg).connect(g);
    if (r() < M.bells) { const nb = 1 + Math.floor(r() * 3); for (let b = 0; b < nb; b++) { const tt = t0 + .5 + r() * (M.bar - 1.5), f = hz(M.root + ch[Math.floor(r() * 3)] + 24); [1, 2.76].forEach((m, j) => osc(c, 'sine', f * m, tt, 3).connect(env(c, tt, .005, 0, 2.6, j ? .015 : .05)).connect(out)); } }
    if (M.pulse) { const beat = 60 / M.pulse; for (let tt = t0; tt < end - .01; tt += beat) {
      const kk = osc(c, 'sine', 85, tt, .5); kk.frequency.exponentialRampToValueAtTime(42, tt + .2); kk.connect(env(c, tt, .003, 0, .3, key === 'upbeat' ? .32 : .22)).connect(out);
      if (key === 'upbeat') [0, .5].forEach(h => { const f = hz(M.root + ch[Math.floor(((tt + h) / beat * 2) % 3)] + 24); osc(c, 'triangle', f, tt + h * beat, .4).connect(env(c, tt + h * beat, .003, 0, .3, .05)).connect(out); });
    } }
  }
}
function duck(gain, base){
  const pcm = AUDIO.pcm, rate = AUDIO.rate, win = Math.round(rate * .1), act = [];
  for (let i = 0; i < pcm.length; i += win) { let s = 0; const e = Math.min(pcm.length, i + win); for (let j = i; j < e; j += 4) s += Math.abs(pcm[j]); act.push(s / ((e - i) / 4) > 700); }
  const on = act.map((a, i) => act.slice(Math.max(0, i - 3), i + 4).some(Boolean));
  gain.gain.setValueAtTime(on[0] ? base * .38 : base, 0); for (let i = 1; i < on.length; i++) if (on[i] !== on[i - 1]) gain.gain.setTargetAtTime(on[i] ? base * .38 : base, Math.max(0, i * .1 - .05), on[i] ? .08 : .4);
}
async function renderMix(){
  const SR = 44100, vdur = AUDIO.pcm.length / AUDIO.rate, dur = vdur + 1.5, c = new OfflineAudioContext(2, Math.ceil(dur * SR), SR);
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = .003; comp.release.value = .25; comp.connect(c.destination);
  const vb = c.createBuffer(1, AUDIO.pcm.length, AUDIO.rate), vc = vb.getChannelData(0); for (let i = 0; i < AUDIO.pcm.length; i++) vc[i] = AUDIO.pcm[i] / 32768;
  const vs = c.createBufferSource(); vs.buffer = vb; vs.connect(comp); vs.start(0);
  const mode = $('st_music').value, vol = +$('st_mvol').value / 100;
  if (mode !== 'off' && vol > 0) {
    const mg = c.createGain(), mf = c.createGain(); mf.gain.setValueAtTime(0, 0); mf.gain.linearRampToValueAtTime(1, 2); mf.gain.setValueAtTime(1, dur - 3); mf.gain.linearRampToValueAtTime(0, dur - .2);
    mg.connect(mf).connect(comp); duck(mg, vol * 2.2);
    if (mode === 'file' && MUSIC) { const mb = await c.decodeAudioData(MUSIC.data.slice(0)), ms = c.createBufferSource(); ms.buffer = mb; ms.loop = true; const fg = c.createGain(); fg.gain.value = .45; ms.connect(fg).connect(mg); ms.start(0); ms.stop(dur); }
    else musicBed(c, mg, dur, currentMood());
  }
  if ($('st_sfx').checked) { const sg = c.createGain(); sg.gain.value = .55; sg.connect(comp); soundPlan().forEach(p => FX[p.fx](c, sg, Math.max(.05, p.t), p.len)); subTimes().forEach(t => FX.click(c, sg, t + .3)); }
  const out = await c.startRendering(); let pk = 0; for (let ch = 0; ch < 2; ch++) { const d = out.getChannelData(ch); for (let i = 0; i < d.length; i += 2) pk = Math.max(pk, Math.abs(d[i])); }
  if (pk > .97) { const k = .97 / pk; for (let ch = 0; ch < 2; ch++) { const d = out.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] *= k; } }
  return MIXBUF = out;
}
function wav2(buf){
  const n = buf.length, ch = buf.numberOfChannels, b = new ArrayBuffer(44 + n * ch * 2), v = new DataView(b), w = (o, s) => [...s].forEach((x, i) => v.setUint8(o + i, x.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const out = new Int16Array(b, 44), cs = [...Array(ch)].map((_, k) => buf.getChannelData(k)); for (let i = 0; i < n; i++) for (let k = 0; k < ch; k++) out[i * ch + k] = Math.max(-1, Math.min(1, cs[k][i])) * 32767;
  return new Blob([b], {type: 'audio/wav'});
}
async function previewMix(){
  if (!AUDIO) { setSt('Make or upload the voice first.', 'b'); return; }
  setSt('Mixing voice, music and sound effects…'); try { const m = await renderMix(); const a = $('st_mixAudio'); a.src = URL.createObjectURL(wav2(m)); a.hidden = false; renderTimes(); setSt('Sound ready: music "' + ($('st_music').value === 'file' && MUSIC ? MUSIC.name : MOODS[currentMood()].label) + '", ' + ($('st_sfx').checked ? soundPlan().length + ' sound effects' : 'no sound effects') + '. Press play to listen.', 'g'); } catch (e) { setSt('Sound mix failed: ' + e.message, 'b'); }
}
function soundForm(save){
  const ids = ['st_music', 'st_mvol', 'st_cap', 'st_channel', 'st_motion'], cks = ['st_sfx', 'st_auto', 'st_subOn'];
  if (save) { const f = {}; ids.forEach(id => f[id] = $(id).value); cks.forEach(id => f[id] = $(id).checked); S.set('sound', f); return; }
  const f = S.get('sound', null); if (!f) return; ids.forEach(id => { if (f[id] != null) $(id).value = f[id]; }); cks.forEach(id => { if (f[id] != null) $(id).checked = f[id]; });
}
function autoReady(){ return AUDIO && P.scenes && P.scenes.every((s, i) => IMAGES[i]); }
function maybeAuto(){ if ($('st_auto').checked && autoReady() && !$('st_vidBtn').disabled) setTimeout(buildVideo, 600); }


// ---------- captions: style follows the niche and the reference ----------
const CAPS = {
  doc:     {label: 'Documentary subtitle', n: 7, size: .045, font: '600 #px Manrope, Arial, sans-serif', fill: '#fff', y: .9, shadow: 'rgba(0,0,0,.9)'},
  pop:     {label: 'Big words (shorts style)', n: 3, size: .085, font: '900 #px Manrope, Arial Black, sans-serif', fill: '#fff', active: '#FFD400', stroke: .016, y: .78, upper: true},
  karaoke: {label: 'Highlighted word', n: 5, size: .058, font: '800 #px Manrope, Arial, sans-serif', fill: '#fff', stroke: .011, y: .86, box: '#ff3b30'},
  box:     {label: 'Clean box', n: 6, size: .048, font: '700 #px Manrope, Arial, sans-serif', fill: '#fff', y: .88, bg: 'rgba(0,0,0,.62)'},
  horror:  {label: 'Slow reveal (horror)', n: 5, size: .05, font: 'italic 600 #px Georgia, serif', fill: '#f2f2f2', y: .88, shadow: 'rgba(170,0,0,.95)', reveal: true}
};
const NICHE_CAP = {'Disaster documentary': 'doc', 'Survival story (animated)': 'pop', 'Fraud explained': 'karaoke', 'Money explained': 'box', 'Folklore & horror': 'horror', 'Custom': 'box'};
function currentCap(){ const v = $('st_cap').value; if (v === 'off' || CAPS[v]) return v; return CAPS[P.caption_style] ? P.caption_style : NICHE_CAP[P.niche] || 'box'; }
function drawCaption(g, W, H, style, txt, t, s){
  const C = CAPS[style]; if (!C) return;
  const words = txt.split(/\s+/).filter(Boolean); if (!words.length) return;
  const len = Math.max(.3, s.end - s.start), tot = words.reduce((a, w) => a + w.length + 1, 0), pos = Math.max(0, (t - s.start) / len) * tot;
  let acc = 0, k = words.length - 1; for (let i = 0; i < words.length; i++) { acc += words[i].length + 1; if (pos < acc) { k = i; break; } }
  const from = Math.floor(k / C.n) * C.n, grp = words.slice(from, from + C.n).map(w => C.upper ? w.toUpperCase() : w), act = k - from;
  let fs = Math.round(H * C.size); g.font = C.font.replace('#', fs);
  const sp = () => g.measureText(' ').width; let ws = grp.map(w => g.measureText(w).width), total = ws.reduce((a, b) => a + b, 0) + sp() * (grp.length - 1);
  if (total > W * .9) { fs = Math.floor(fs * W * .9 / total); g.font = C.font.replace('#', fs); ws = grp.map(w => g.measureText(w).width); total = ws.reduce((a, b) => a + b, 0) + sp() * (grp.length - 1); }
  const y = H * C.y, pad = fs * .35; let x = (W - total) / 2; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (C.bg) { g.fillStyle = C.bg; g.beginPath(); g.roundRect ? g.roundRect(x - pad * 1.4, y - fs * .75, total + pad * 2.8, fs * 1.5, fs * .3) : g.rect(x - pad * 1.4, y - fs * .75, total + pad * 2.8, fs * 1.5); g.fill(); }
  grp.forEach((w, i) => {
    if (C.reveal && i > act) { x += ws[i] + sp(); return; }
    if (C.box && i === act) { g.fillStyle = C.box; g.beginPath(); g.roundRect ? g.roundRect(x - pad * .6, y - fs * .7, ws[i] + pad * 1.2, fs * 1.4, fs * .22) : g.rect(x - pad * .6, y - fs * .7, ws[i] + pad * 1.2, fs * 1.4); g.fill(); }
    if (C.shadow) { g.shadowColor = C.shadow; g.shadowBlur = fs * .45; }
    if (C.stroke) { g.lineWidth = H * C.stroke; g.strokeStyle = 'rgba(0,0,0,.92)'; g.strokeText(w, x, y); }
    g.fillStyle = C.active && i === act ? C.active : C.fill; g.fillText(w, x, y); g.shadowBlur = 0; g.shadowColor = 'transparent';
    x += ws[i] + sp();
  });
}

// ---------- publish kit: title, description, tags, 2 thumbnails ----------
const THUMB_LOOK = {'Disaster documentary': {fill: '#FFD400', stroke: '#000'}, 'Survival story (animated)': {fill: '#fff', stroke: '#1b2a4a'}, 'Fraud explained': {fill: '#FFD400', stroke: '#000'}, 'Money explained': {fill: '#fff', stroke: '#0b3d2e'}, 'Folklore & horror': {fill: '#fff', stroke: '#5a0000'}, 'Custom': {fill: '#fff', stroke: '#000'}};
let THUMBS = [null, null];
function kitDesc(){ const ch = chaptersText(); return (P.description || '') + (ch ? '\n\nChapters\n' + ch : '') + ((P.hashtags || []).length ? '\n\n' + P.hashtags.join(' ') : ''); }
function kitTags(){ const out = []; let n = 0; for (const t of (P.tags || []).map(x => String(x).replace(/[<>,]/g, '').trim()).filter(Boolean)) { if (n + t.length + 1 > 480) break; out.push(t); n += t.length + 1; } return out.join(', '); }
function renderKit(){
  if (!P.titles) return; P.kit = P.kit || {};
  $('k_title').value = P.kit.title || P.best_title || P.titles[0]; $('k_desc').value = P.kit.desc || kitDesc(); $('k_tags').value = P.kit.tags || kitTags();
  $('k_tpick').innerHTML = P.titles.map(t => '<button class="sm" type="button" data-tpick="' + esc(t) + '">' + esc(t) + '</button>').join('');
  [0, 1].forEach(i => { $('k_tt' + i).value = P.kit['tt' + i] ?? (P.thumbnail_text || [])[i] ?? ''; $('k_tp' + i).textContent = (P.thumbnail_prompts || [])[i] || ''; drawThumb(i); });
  kitCounts();
}
function kitCounts(){ const t = $('k_title').value.length, g = $('k_tags').value.length; $('k_tlen').textContent = t + '/100' + (t > 60 ? ' · may be cut on phones' : ''); $('k_tlen').className = t > 60 ? 'warn' : 'mute'; $('k_glen').textContent = g + '/500'; }
function kitSave(){ P.kit = {title: $('k_title').value, desc: $('k_desc').value, tags: $('k_tags').value, tt0: $('k_tt0').value, tt1: $('k_tt1').value}; saveP(); kitCounts(); }
async function drawThumb(i){
  const cv = $('k_tc' + i), g = cv.getContext('2d'), W = 1280, H = 720, look = THUMB_LOOK[P.niche] || THUMB_LOOK.Custom;
  g.fillStyle = '#111827'; g.fillRect(0, 0, W, H);
  if (THUMBS[i]) { const im = await loadImg(THUMBS[i]), c = Math.max(W / im.width, H / im.height); g.drawImage(im, (W - im.width * c) / 2, (H - im.height * c) / 2, im.width * c, im.height * c); }
  else { g.fillStyle = '#6b7280'; g.font = '600 34px Manrope, Arial'; g.textAlign = 'center'; g.fillText('Drop or choose the image you made in Flow', W / 2, H / 2 + 150); }
  const txt = ($('k_tt' + i).value || '').toUpperCase().trim(); if (!txt) return;
  const gr = g.createLinearGradient(0, 0, W * .62, 0); gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W * .62, H);
  const words = txt.split(/\s+/), lines = words.length > 2 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [txt];
  let fs = 150; g.font = '900 ' + fs + 'px Manrope, Arial Black, sans-serif'; while (Math.max(...lines.map(l => g.measureText(l).width)) > W * .56 && fs > 60) { fs -= 6; g.font = '900 ' + fs + 'px Manrope, Arial Black, sans-serif'; }
  g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const y0 = H / 2 - (lines.length - 1) * fs * .55;
  lines.forEach((l, k) => { const y = y0 + k * fs * 1.1; g.lineWidth = fs * .16; g.strokeStyle = look.stroke; g.strokeText(l, 56, y); g.fillStyle = k === lines.length - 1 ? look.fill : '#fff'; g.fillText(l, 56, y); });
}
function thumbBlob(i){ return new Promise(r => $('k_tc' + i).toBlob(r, 'image/png')); }
async function thumbGemini(i){
  const pr = (P.thumbnail_prompts || [])[i]; if (!pr) return;
  setSt('Making thumbnail ' + 'AB'[i] + ' with Gemini…'); try { THUMBS[i] = await gImage(pr + '. 16:9 YouTube thumbnail, leave the left third simple for big text.'); await drawThumb(i); setSt('Thumbnail ' + 'AB'[i] + ' ready.', 'g'); } catch (e) { setSt(e.message, 'b'); }
}
function copyField(id, btn){ const el = $(id); navigator.clipboard.writeText(el.value ?? el.textContent).then(() => { const o = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => btn.textContent = o, 1200); }); }
function dlBlob(blob, name){ const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
function fileName(){ return ($('k_title')?.value || P.best_title || 'video').replace(/[^\w\- ]+/g, '').trim().slice(0, 50) || 'video'; }

// ---------- subscribe reminder ----------
function subTimes(){
  if (!$('st_subOn').checked || !AUDIO) return []; const T = AUDIO.sceneTimes, dur = AUDIO.pcm.length / AUDIO.rate, n = +P.subscribe_scene;
  const mid = n >= 1 && n <= T.length && T[n - 1].start > 20 ? T[n - 1].start : dur > 60 ? dur * .65 : -1, out = [];
  if (mid > 0) out.push(mid); if (dur > 12) out.push(Math.max(mid + 8, dur - 5)); return out.filter(t => t < dur);
}
function drawSub(g, W, H, t, times){
  const name = $('st_channel').value.trim();
  for (const t0 of times) { const k = t - t0; if (k < 0 || k > 4.2) continue;
    const a = Math.min(1, k / .35, (4.2 - k) / .35), e = 1 - Math.pow(1 - Math.min(1, k / .35), 3), s = H / 720;
    const bw = 250 * s, bh = 58 * s, x = W - bw - 34 * s + (1 - e) * 80 * s, y = 34 * s;
    g.globalAlpha = a; g.fillStyle = k > 1.2 ? '#272727' : '#ff0000'; g.beginPath(); g.roundRect ? g.roundRect(x, y, bw, bh, bh / 2) : g.rect(x, y, bw, bh); g.fill();
    g.fillStyle = '#fff'; g.font = '800 ' + Math.round(22 * s) + 'px Manrope, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k > 1.2 ? 'SUBSCRIBED ✓' : 'SUBSCRIBE', x + bw / 2, y + bh / 2 + 1);
    if (name) { g.font = '700 ' + Math.round(18 * s) + 'px Manrope, Arial, sans-serif'; g.lineWidth = 5 * s; g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineJoin = 'round'; g.strokeText(name, x + bw / 2, y + bh + 22 * s); g.fillText(name, x + bw / 2, y + bh + 22 * s); }
    g.globalAlpha = 1; }
}

// ---------- 4. video ----------
function loadImg(src){ return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; }); }
async function buildVideo(){
  if (!AUDIO) { setSt('Make or upload the voice first.', 'b'); return; }
  const missing = P.scenes.map((s, i) => IMAGES[i] ? 0 : i + 1).filter(Boolean);
  if (missing.length) { setSt('Missing images for scenes: ' + missing.slice(0, 12).join(', ') + (missing.length > 12 ? '…' : ''), 'b'); return; }
  const b = $('st_vidBtn'); b.disabled = true;
  try {
    setSt('Loading images…'); const imgs = []; for (const src of IMAGES.slice(0, P.scenes.length)) imgs.push(await loadImg(src));
    const [W, H] = $('st_res').value.split('x').map(Number), cv = $('st_canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    if (document.hidden) { setSt('Come back to this tab: the video starts recording as soon as you see it.', 'w'); await new Promise(r => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r(); } }; document.addEventListener('visibilitychange', f); }); }
    setSt('Mixing voice, music and sound effects…'); const buf = await renderMix(), ac = new AudioContext();
    if (ac.state !== 'running') { try { await ac.resume(); } catch (e) {} }
    if (ac.state !== 'running') { setSt('Click anywhere on this page to start recording the video.', 'w'); await new Promise(r => { const f = async () => { try { await ac.resume(); } catch (e) {} if (ac.state === 'running') { document.removeEventListener('pointerdown', f); r(); } }; document.addEventListener('pointerdown', f); }); }
    const src = ac.createBufferSource(); src.buffer = buf; const dest = ac.createMediaStreamDestination(); src.connect(dest);
    const stream = new MediaStream([...cv.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const mime = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(stream, {mimeType: mime, videoBitsPerSecond: W >= 1920 ? 8e6 : 5e6}), chunks = [];
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const T = AUDIO.sceneTimes, dur = buf.duration - .3, cap = currentCap(), subs = subTimes(), fade = .45;
    const draw = (i, t, alpha) => {
      const im = imgs[i], s = T[i], len = Math.max(.5, s.end - s.start), p = Math.min(1, Math.max(0, (t - s.start) / len)), dir = i % 4;
      const mo = $('st_motion').value, z = mo === 'none' ? 1 : mo === 'soft' ? 1 + .035 * p : dir % 2 ? 1.12 - .1 * p : 1.02 + .1 * p, cover = Math.max(W / im.width, H / im.height) * z, w = im.width * cover, h = im.height * cover;
      const px = mo !== 'kb' ? 0 : (dir === 2 ? -1 : dir === 3 ? 1 : 0) * (w - W) * .35 * (p - .5), py = mo !== 'kb' ? 0 : (dir < 2 ? (h - H) * .2 * (p - .5) : 0);
      g.globalAlpha = alpha; g.drawImage(im, (W - w) / 2 + px, (H - h) / 2 + py, w, h); g.globalAlpha = 1;
    };
    rec.start(1000); const t0 = ac.currentTime + .15; src.start(t0);
    setSt('Recording the video in real time (' + tc(dur) + '). Keep this tab open and visible until it ends.');
    await new Promise(done => {
      const frame = () => {
        const t = ac.currentTime - t0; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
        let i = T.findIndex(s => t < s.end); if (i < 0) i = T.length - 1;
        draw(i, t, 1); if (i + 1 < T.length && T[i].end - t < fade) draw(i + 1, t, 1 - (T[i].end - t) / fade);
        if (cap !== 'off' && t >= 0) drawCaption(g, W, H, cap, P.scenes[i].text, t, T[i]); if (subs.length) drawSub(g, W, H, t, subs);
        $('st_prog').style.width = Math.min(100, Math.max(0, t / dur * 100)) + '%';
        if (t < dur + .3) requestAnimationFrame(frame); else done();
      };
      requestAnimationFrame(frame);
    });
    rec.stop(); await new Promise(r => rec.onstop = r); ac.close();
    const blob = new Blob(chunks, {type: mime.split(';')[0]}), ext = mime.includes('mp4') ? 'mp4' : 'webm';
    P.videoExt = ext; window.__tsVideo = blob; $('st_out').src = URL.createObjectURL(blob); $('st_outbox').hidden = false; step(5);
    setSt('Video ready (' + ext.toUpperCase() + ', ' + (blob.size / 1e6).toFixed(1) + ' MB). Copy the title, description and tags below, then download the video.', 'g');
    $('st_dlVid').disabled = false;
  } catch (e) { setSt('Video failed: ' + e.message, 'b'); }
  b.disabled = false;
}

// ---------- upload pack & export ----------
function chaptersText(){
  if (!P.sections?.length || !P.sceneTimes) return '';
  const lines = P.sections.map(s => ({t: P.sceneTimes[Math.max(0, Math.min(P.sceneTimes.length - 1, (s.first_scene || 1) - 1))]?.start || 0, title: s.title})).sort((a, b) => a.t - b.t);
  lines[0].t = 0; const ok = lines.filter((x, i) => i === 0 || x.t - lines[i - 1].t >= 10);
  return ok.length >= 3 ? ok.map(x => tc(x.t) + ' ' + x.title).join('\n') : '';
}
function uploadText(){
  if (!P.titles) return '';
  const ch = chaptersText();
  return 'TITLE\n' + ($('k_title')?.value || P.best_title || P.titles[0]) + '\n\nOTHER TITLES\n' + P.titles.join('\n') + '\n\nDESCRIPTION\n' + (P.description || '') + (ch ? '\n\nChapters\n' + ch : '') + '\n\n' + (P.hashtags || []).join(' ') +
    '\n\nTAGS\n' + (P.tags || []).join(', ') + '\n\nTHUMBNAIL TEXT\n' + (P.thumbnail_text || []).join(' | ') + '\n\nTHUMBNAIL PROMPTS\n' + (P.thumbnail_prompts || []).join('\n\n') +
    '\n\nSETTINGS\nAudience: not made for kids\nAltered or synthetic content: Yes (AI voice and images)\nPaid promotion: No' + '\n\nFACTS TO DOUBLE-CHECK\n' + (P.facts_to_check || []).map(x => '- ' + x).join('\n');
}
function renderUpload(){ $('st_upload').value = uploadText(); }
async function exportZip(){
  if (!window.JSZip) { setSt('ZIP tool is still loading. Try again in a few seconds.', 'w'); return; }
  const z = new JSZip(), name = fileName();
  z.file('upload.txt', uploadText());
  if ($('k_title')) { z.file('title.txt', $('k_title').value); z.file('description.txt', $('k_desc').value); z.file('tags.txt', $('k_tags').value); for (const i of [0, 1]) z.file('thumbnail-' + 'AB'[i] + '.png', await thumbBlob(i)); }
  z.file('script.txt', P.scenes.map(s => s.text).join('\n\n'));
  z.file('scenes.csv', 'scene,start,end,text,image_prompt\n' + P.scenes.map((s, i) => [s.n, P.sceneTimes?.[i]?.start?.toFixed(2) ?? '', P.sceneTimes?.[i]?.end?.toFixed(2) ?? '', s.text, s.prompt].map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n'));
  z.file('image-prompts.txt', P.scenes.map(s => String(s.n).padStart(3, '0') + '  ' + s.prompt).join('\n\n'));
  z.file('voice-prompt.txt', 'Voice: ' + P.voice + '\nStyle: ' + P.vstyle + '\n\n' + P.scenes.map(s => s.text).join(' '));
  if (P.sceneTimes) z.file('subtitles.srt', P.scenes.map((s, i) => { const f = x => { const ms = Math.round(x * 1000); return new Date(ms).toISOString().substr(11, 12).replace('.', ','); }; return (i + 1) + '\n' + f(P.sceneTimes[i].start) + ' --> ' + f(P.sceneTimes[i].end) + '\n' + s.text + '\n'; }).join('\n'));
  if (AUDIO) z.file('voice.wav', wav(AUDIO.pcm, AUDIO.rate));
  if (MIXBUF) { z.file('voice-music-sfx.wav', wav2(MIXBUF)); z.file('sound-plan.txt', 'Music: ' + ($('st_music').value === 'file' && MUSIC ? MUSIC.name : MOODS[currentMood()].label + ' (made by TrendScope, free to use)') + '\n\n' + soundPlan().map(p => tc(p.t) + '  scene ' + (p.i + 1) + '  ' + p.fx).join('\n')); }
  const imgs = z.folder('images');
  for (let i = 0; i < P.scenes.length; i++) if (IMAGES[i]) { const bl = await (await fetch(IMAGES[i])).blob(); imgs.file(String(i + 1).padStart(3, '0') + (bl.type.includes('jpeg') ? '.jpg' : '.png'), bl); }
  if (window.__tsVideo) z.file(name + '.' + (P.videoExt || 'mp4'), window.__tsVideo);
  setSt('Packing the folder…');
  const out = await z.generateAsync({type: 'blob'}), a = document.createElement('a'); a.href = URL.createObjectURL(out); a.download = name + '.zip'; document.body.appendChild(a); a.click(); a.remove();
  setSt('Downloaded ' + name + '.zip', 'g');
}

// ---------- render ----------
function renderP(){
  if (!P.scenes) { $('st_result').hidden = true; return; }
  $('st_result').hidden = false;
  $('st_titles').innerHTML = (P.titles || []).map(t => '<li' + (t === P.best_title ? ' class="best"' : '') + '>' + esc(t) + '</li>').join('');
  $('st_hooks').innerHTML = (P.hooks || []).map(t => '<li>' + esc(t) + '</li>').join('');
  $('st_facts').innerHTML = (P.facts_to_check || []).map(t => '<li>' + esc(t) + '</li>').join('') || '<li class="mute">None listed.</li>';
  $('st_chars').innerHTML = (P.characters || []).map(c => '<li><b>' + esc(c.name) + ':</b> ' + esc(c.look) + '</li>').join('') || '<li class="mute">No recurring characters.</li>';
  $('st_scenes').innerHTML = P.scenes.map((s, i) => '<div class="scene" data-i="' + i + '"><div class="simg">' + (IMAGES[i] ? '<img src="' + IMAGES[i] + '" alt="">' : '<span>' + String(i + 1).padStart(3, '0') + '</span>') + '</div><div><div class="stime mute"></div><p>' + esc(s.text) + '</p><div class="sprompt">' + esc(s.prompt) + '</div><button class="sm" type="button" data-copy="' + i + '">Copy prompt</button></div></div>').join('');
  $('st_vp').value = 'Voice: ' + P.voice + '\nStyle: ' + P.vstyle + '\n\n' + P.scenes.map(s => s.text).join(' ');
  renderTimes(); renderUpload(); renderKit();
}
function renderTimes(){ if (!P.sceneTimes) return; const fx = {}; if (AUDIO && $('st_sfx')?.checked) try { soundPlan().forEach(p => fx[p.i] = p.fx); } catch (e) {} document.querySelectorAll('#st_scenes .scene').forEach((el, i) => { const t = P.sceneTimes[i]; if (t) el.querySelector('.stime').textContent = 'Scene ' + (i + 1) + ' · ' + tc(t.start) + ' – ' + tc(t.end) + (fx[i] ? ' · sound: ' + fx[i] : ''); }); }

// ---------- settings: Gemini key ----------
async function testGKey(){
  $('gkMsg').textContent = 'Testing…';
  try { const m = await loadModels(); $('gkMsg').innerHTML = '<span class="pill g">Key works: ' + m.text.length + ' text, ' + m.tts.length + ' voice, ' + m.image.length + ' image models</span>'; }
  catch (e) { $('gkMsg').innerHTML = '<span class="pill b">' + esc(e.message) + '</span>'; }
}

// ---------- wiring ----------
window.tsStudioSeed = d => { seed(d); };
// Files from other tabs (Flow images, etc.) and the finished video to other tabs, with window.postMessage.
window.addEventListener('message', async e => {
  const d = e.data; if (!d || d.ts !== 'trendscope') return;
  const reply = m => { try { e.source && e.source.postMessage(Object.assign({ts: 'trendscope'}, m), '*'); } catch (x) {} };
  if (d.type === 'ping') return reply({type: 'pong', scenes: (P.scenes || []).length, audio: !!AUDIO});
  if (d.type === 'images' && Array.isArray(d.files)) {
    const files = d.files.map((f, i) => new File([f.blob], f.name || ('flow-' + String(i + 1).padStart(3, '0') + '.png'), {type: f.blob.type || 'image/png', lastModified: Date.now() + i}));
    const b = document.querySelector('aside nav button[data-v=studio]'); if (b) b.click();
    reply({type: 'ack', n: files.length}); await uploadImages(files); reply({type: 'placed', status: $('st_status').innerText});
  }
  if (d.type === 'getVideo') { if (!window.__tsVideo) return reply({type: 'video', error: 'no video yet'}); reply({type: 'video', blob: window.__tsVideo, name: fileName() + '.' + (P.videoExt || 'mp4')}); }
  if (d.type === 'getThumbs') { const out = []; for (const i of [0, 1]) out.push({blob: await thumbBlob(i), name: fileName() + '-thumbnail-' + 'AB'[i] + '.png'}); reply({type: 'thumbs', files: out}); }
});
// Load a ready script (for example a tutorial) without writing it with Gemini: {titles, best_title, scenes:[{text, prompt}], ...}
window.tsStudioImport = d => { if (d.settings) Object.entries(d.settings).forEach(([id, v]) => { const e = $(id); if (!e) return; if (e.type === 'checkbox') e.checked = !!v; else e.value = v; e.dispatchEvent(new Event('change')); }); P = {titles: [d.best_title || 'Video'], best_title: d.best_title || 'Video', hooks: [], facts_to_check: [], characters: [], sections: [], tags: [], hashtags: [], thumbnail_text: [], thumbnail_prompts: [], description: '', ...d, scenes: d.scenes.map((x, i) => ({n: i + 1, text: x.text, prompt: x.prompt || '', sfx: x.sfx || 'none'})), niche: d.niche || $('st_niche').value, voice: d.voice || $('st_voice').value, vstyle: d.vstyle || $('st_vstyle').value, look: '', sec: 6, created: Date.now()};
  if (d.voice) $('st_voice').value = d.voice; if (d.vstyle) $('st_vstyle').value = d.vstyle; saveP(); AUDIO = null; MIXBUF = null; IMAGES = []; THUMBS = [null, null]; idb.del('audio'); renderP(); step(2); setSt('Script loaded: ' + P.scenes.length + ' scenes. Make the voice.', 'g'); };
function init(){
  $('st_niche').innerHTML = Object.keys(PLAYBOOKS).map(k => '<option>' + esc(k) + '</option>').join('');
  $('st_voice').innerHTML = VOICES.map(v => '<option>' + v + '</option>').join('');
  const last = S.get('studio_form', null);
  if (last) { ['st_niche','st_idea','st_ref','st_len','st_sec','st_lang','st_voice','st_vstyle','st_look','st_res','st_notes'].forEach(id => { if (last[id] != null && $(id)) $(id).value = last[id]; }); }
  else onNiche();
  $('st_niche').addEventListener('change', () => onNiche());
  document.querySelectorAll('#v-studio input, #v-studio select, #v-studio textarea').forEach(el => el.addEventListener('change', () => {
    const f = {}; ['st_niche','st_idea','st_ref','st_len','st_sec','st_lang','st_voice','st_vstyle','st_look','st_res','st_notes'].forEach(id => f[id] = $(id).value); S.set('studio_form', f); }));
  $('st_write').addEventListener('click', writeAll);
  $('st_voiceBtn').addEventListener('click', makeVoice);
  $('st_voiceFile').addEventListener('change', e => e.target.files[0] && uploadVoice(e.target.files[0]));
  $('st_imgBtn').addEventListener('click', () => makeImages(false));
  $('st_imgRetry').addEventListener('click', () => makeImages(true));
  $('st_imgFiles').addEventListener('change', e => uploadImages(e.target.files));
  $('st_imgDir').addEventListener('change', e => uploadImages(e.target.files));
  const dz = $('st_drop');
  dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', async e => { e.preventDefault(); dz.classList.remove('over'); uploadImages(await filesFromDrop(e.dataTransfer)); });
  document.addEventListener('paste', e => { if (!$('v-studio').classList.contains('on')) return; const fs = [...(e.clipboardData?.files || [])].filter(f => /^image\//.test(f.type)); if (fs.length) { e.preventDefault(); uploadImages(fs); } });
  $('st_vidBtn').addEventListener('click', buildVideo);
  $('st_music').innerHTML = '<option value="auto">Auto (fits the video)</option>' + Object.entries(MOODS).map(([k, m]) => '<option value="' + k + '">' + m.label + '</option>').join('') + '<option value="file">My own music file…</option><option value="off">No music</option>';
  soundForm(false);
  ['st_music', 'st_mvol', 'st_cap', 'st_sfx', 'st_auto', 'st_channel', 'st_subOn', 'st_motion'].forEach(id => $(id).addEventListener('change', () => { soundForm(true); MIXBUF = null; renderTimes(); }));
  $('st_music').addEventListener('change', () => { if ($('st_music').value === 'file' && !MUSIC) $('st_musicFile').click(); });
  $('st_musicFile').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; MUSIC = {name: f.name, data: await f.arrayBuffer()}; idb.set('music', MUSIC); $('st_music').value = 'file'; soundForm(true); setSt('Music file ready: ' + f.name + '. It loops under the voice and gets quieter when the narrator speaks.', 'g'); });
  idb.get('music').then(m => { if (m && m.data) MUSIC = m; }).catch(() => {});
  $('st_mixBtn').addEventListener('click', previewMix);
  $('st_importFile').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { window.tsStudioImport(JSON.parse(await f.text())); } catch (x) { setSt('This file is not a TrendScope script: ' + x.message, 'b'); } e.target.value = ''; });
  $('st_cap').innerHTML = '<option value="auto">Auto (fits niche + reference)</option>' + Object.entries(CAPS).map(([k, c]) => '<option value="' + k + '">' + c.label + '</option>').join('') + '<option value="off">No captions</option>';
  soundForm(false);
  $('st_dlVid').addEventListener('click', () => window.__tsVideo && dlBlob(window.__tsVideo, fileName() + '.' + (P.videoExt || 'mp4')));
  document.addEventListener('click', e => { const c = e.target.closest('[data-kcopy]'); if (c) copyField(c.dataset.kcopy, c); const tp = e.target.closest('[data-tpick]'); if (tp) { $('k_title').value = tp.dataset.tpick; kitSave(); }
    const th = e.target.closest('[data-thumb]'); if (th) { const [act, i] = th.dataset.thumb.split(':'); if (act === 'pick') $('k_tf' + i).click(); if (act === 'gem') thumbGemini(+i); if (act === 'dl') thumbBlob(+i).then(b => dlBlob(b, fileName() + '-thumbnail-' + 'AB'[i] + '.png')); } });
  ['k_title', 'k_desc', 'k_tags'].forEach(id => $(id).addEventListener('input', kitSave));
  [0, 1].forEach(i => { $('k_tt' + i).addEventListener('input', () => { kitSave(); drawThumb(i); }); $('k_tf' + i).addEventListener('change', e => { const f = e.target.files[0]; if (f) { THUMBS[i] = URL.createObjectURL(f); drawThumb(i); } });
    const cv = $('k_tc' + i); cv.addEventListener('dragover', e => e.preventDefault()); cv.addEventListener('drop', e => { e.preventDefault(); const f = [...e.dataTransfer.files].find(x => /^image\//.test(x.type)); if (f) { THUMBS[i] = URL.createObjectURL(f); drawThumb(i); } }); });
  $('st_zip').addEventListener('click', exportZip);
  $('st_copyAll').addEventListener('click', async e => { try { await navigator.clipboard.writeText(P.scenes.map(s => String(s.n).padStart(3, '0') + '  ' + s.prompt).concat((P.thumbnail_prompts || []).slice(0, 2).map((t, k) => 'THUMBNAIL ' + 'AB'[k] + '  ' + t + ', 16:9')).join('\n\n')); e.target.textContent = 'Copied'; } catch (x) { e.target.textContent = 'Copy failed'; } });
  $('st_scenes').addEventListener('click', async e => { const i = e.target.dataset.copy; if (i == null) return; try { await navigator.clipboard.writeText(P.scenes[+i].prompt); e.target.textContent = 'Copied'; setTimeout(() => e.target.textContent = 'Copy prompt', 1200); } catch (x) {} });
  $('gkSave').addEventListener('click', () => { S.set('gkey', $('gkey').value.trim()); $('gkMsg').innerHTML = '<span class="pill g">Saved</span>'; });
  $('gkTest').addEventListener('click', testGKey);
  ['text','tts','image'].forEach(k => $('gm_' + k).addEventListener('change', () => { const c = S.get('gpick', {}); c[k] = $('gm_' + k).value; S.set('gpick', c); }));
  if (S.get('gkey', '')) $('gkey').value = S.get('gkey', '');
  fillModelSelects(); renderP(); restoreAudio();
  const sd = S.get('studio_seed', null); if (sd) { seed(sd); S.set('studio_seed', null); }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
