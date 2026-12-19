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

NICHE PLAYBOOK (follow it):
${p.rules}

${refNotes ? 'REFERENCE VIDEO ANALYSIS (copy its structure, pacing and hook mechanics, never its words):\n' + refNotes + '\n' : ''}
VISUAL STYLE for every image (repeat these style words inside every image prompt so all images match): ${$('st_look').value}

IMAGE PROMPT RULES: each prompt describes exactly what the narration of that scene talks about, in one rich sentence of 25-45 words: subject, action, setting, time of day, camera angle, lighting, mood, then the style words. Keep recurring characters identical (same age, clothes, hair) by reusing their description from the "characters" list. No text or letters in images, no logos, no real identifiable faces of real people, no gore.

Return JSON only, with this exact shape:
{
 "titles": [5 title options, under 60 characters, curiosity + concrete detail, no clickbait lies],
 "best_title": "the strongest one",
 "hooks": [3 alternative first lines],
 "thumbnail_text": [3 options of 2-4 words],
 "thumbnail_prompts": [2 image prompts for a 16:9 thumbnail: one clear subject, strong contrast, emotion, empty space for text, same style],
 "characters": [{"name": "", "look": "fixed visual description"}],
 "sections": [{"title": "chapter title", "first_scene": 1}],
 "scenes": [{"n": 1, "text": "exact narration for this scene", "prompt": "image prompt"}],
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
  const prompt = 'Analyze this YouTube video as a retention expert. In under 250 words give: 1) the exact hook mechanics of the first 15 seconds, 2) the structure as a list of beats with rough timestamps, 3) pacing (sentence length, how often a new question opens), 4) narration tone, 5) visual style of the images, 6) why it got so many views for a small channel. Do not quote more than 10 words.';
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
    out.scenes = out.scenes.map((s, i) => ({n: i + 1, text: String(s.text || '').trim(), prompt: String(s.prompt || '').trim()})).filter(s => s.text);
    P = {...out, refNotes, niche: $('st_niche').value, idea: $('st_idea').value.trim(), ref: $('st_ref').value.trim(), voice: $('st_voice').value, vstyle: $('st_vstyle').value, look: $('st_look').value, sec: +$('st_sec').value, created: Date.now()};
    saveP(); AUDIO = null; IMAGES = []; idb.del('audio'); renderP(); step(2);
    setSt('Done: ' + P.scenes.length + ' scenes. Check the facts list, then make the voice.', 'g');
  } catch (e) { setSt(e.message, 'b'); }
  b.disabled = false;
}

// ---------- 2. voice ----------
function chunks(){
  const out = []; let cur = {from: 0, to: -1, words: 0};
  P.scenes.forEach((s, i) => { const w = s.text.split(/\s+/).length; if (cur.words + w > 90 && cur.to >= cur.from) { out.push(cur); cur = {from: i, to: i - 1, words: 0}; } cur.to = i; cur.words += w; });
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
    $('st_audio').src = URL.createObjectURL(wav(pcm, rate)); renderTimes(); renderUpload(); step(3);
    setSt('Voice ready: ' + tc(P.duration) + '. Listen, then make the images.', 'g');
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
  const named = all.filter(f => /^\d{1,3}[^\d]/.test(f.name) && num(f) >= 1 && num(f) <= P.scenes.length), rest = all.filter(f => !named.includes(f));
  named.forEach(f => { const idx = num(f) - 1; IMAGES[idx] = URL.createObjectURL(f); paintThumb(idx); });
  if (rest.length) {
    let placed = false;
    if (S.get('gkey', '')) { try { await autoMatch(rest); placed = true; } catch (e) { setSt('Auto-placing failed (' + e.message + '). Placing in download order instead.', 'w'); await sleep(1500); } }
    if (!placed) rest.sort((a, b) => a.lastModified - b.lastModified).forEach(f => { const idx = freeSlot(); if (idx < 0) return; IMAGES[idx] = URL.createObjectURL(f); paintThumb(idx); });
  }
  const have = P.scenes.filter((s, i) => IMAGES[i]).length; step(have === P.scenes.length ? 4 : 3);
  setSt(have + '/' + P.scenes.length + ' images placed. Check the scenes below; to swap one, upload it again named with its number (e.g. 007.png).', have === P.scenes.length ? 'g' : 'w');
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
  const briefs = sceneBriefs().join('\n'), imgs = [];
  for (let i = 0; i < files.length; i++) { setSt('Reading image ' + (i + 1) + '/' + files.length + '…'); imgs.push(await shrink(files[i])); }
  const cands = [];
  for (let b = 0; b < imgs.length; b += 6) {
    const batch = imgs.slice(b, b + 6);
    setSt('Gemini is matching images ' + (b + 1) + '–' + (b + batch.length) + ' of ' + imgs.length + ' to the scenes…');
    const parts = batch.flatMap((x, k) => [{text: 'IMAGE ' + (k + 1) + ':'}, {inlineData: {mimeType: 'image/jpeg', data: x.b64}}]);
    const out = await gText('These are the scenes of a video (number: what the image should show):\n' + briefs + '\n\nFor each of the ' + batch.length + ' images above, in order, give the 3 scene numbers it fits best, best first. Return JSON only: {"matches": [[best, second, third], ...]} with exactly ' + batch.length + ' lists.', null, true, parts);
    const m = out.matches || [];
    batch.forEach((x, k) => cands.push({url: x.url, c: (m[k] || []).map(Number).filter(n => n >= 1 && n <= P.scenes.length)}));
  }
  // give each scene at most one image: first choices first, then second, then third
  const left = [...cands];
  for (let r = 0; r < 3; r++) for (const x of [...left]) { const n = x.c[r]; if (n && !IMAGES[n - 1]) { IMAGES[n - 1] = x.url; paintThumb(n - 1); left.splice(left.indexOf(x), 1); } }
  left.forEach(x => { const idx = freeSlot(); if (idx >= 0) { IMAGES[idx] = x.url; paintThumb(idx); } });
}
function paintThumb(i){ const el = document.querySelector('#st_scenes [data-i="' + i + '"] .simg'); if (el) el.innerHTML = '<img src="' + IMAGES[i] + '" alt="">'; }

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
    const ac = new AudioContext(), buf = ac.createBuffer(1, AUDIO.pcm.length, AUDIO.rate), ch = buf.getChannelData(0);
    for (let i = 0; i < AUDIO.pcm.length; i++) ch[i] = AUDIO.pcm[i] / 32768;
    const src = ac.createBufferSource(); src.buffer = buf; const dest = ac.createMediaStreamDestination(); src.connect(dest);
    const stream = new MediaStream([...cv.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const mime = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(stream, {mimeType: mime, videoBitsPerSecond: W >= 1920 ? 8e6 : 5e6}), chunks = [];
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const T = AUDIO.sceneTimes, dur = AUDIO.pcm.length / AUDIO.rate, caps = $('st_caps').checked, fade = .45;
    const draw = (i, t, alpha) => {
      const im = imgs[i], s = T[i], len = Math.max(.5, s.end - s.start), p = Math.min(1, Math.max(0, (t - s.start) / len)), dir = i % 4;
      const z = dir % 2 ? 1.12 - .1 * p : 1.02 + .1 * p, cover = Math.max(W / im.width, H / im.height) * z, w = im.width * cover, h = im.height * cover;
      const px = (dir === 2 ? -1 : dir === 3 ? 1 : 0) * (w - W) * .35 * (p - .5), py = (dir < 2 ? (h - H) * .2 * (p - .5) : 0);
      g.globalAlpha = alpha; g.drawImage(im, (W - w) / 2 + px, (H - h) / 2 + py, w, h); g.globalAlpha = 1;
    };
    const caption = (txt, t, s) => {
      const words = txt.split(/\s+/), k = Math.min(words.length - 1, Math.floor((t - s.start) / Math.max(.3, (s.end - s.start)) * words.length)), from = Math.floor(k / 6) * 6, line = words.slice(from, from + 6).join(' ');
      g.font = '800 ' + Math.round(H * .055) + 'px Manrope, Arial, sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round';
      g.lineWidth = H * .012; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(line, W / 2, H * .9); g.fillStyle = '#fff'; g.fillText(line, W / 2, H * .9);
    };
    rec.start(1000); const t0 = ac.currentTime + .15; src.start(t0);
    setSt('Recording the video in real time (' + tc(dur) + '). Keep this tab open and visible until it ends.');
    await new Promise(done => {
      const frame = () => {
        const t = ac.currentTime - t0; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
        let i = T.findIndex(s => t < s.end); if (i < 0) i = T.length - 1;
        draw(i, t, 1); if (i + 1 < T.length && T[i].end - t < fade) draw(i + 1, t, 1 - (T[i].end - t) / fade);
        if (caps && t >= 0) caption(P.scenes[i].text, t, T[i]);
        $('st_prog').style.width = Math.min(100, Math.max(0, t / dur * 100)) + '%';
        if (t < dur + .3) requestAnimationFrame(frame); else done();
      };
      requestAnimationFrame(frame);
    });
    rec.stop(); await new Promise(r => rec.onstop = r); ac.close();
    const blob = new Blob(chunks, {type: mime.split(';')[0]}), ext = mime.includes('mp4') ? 'mp4' : 'webm';
    P.videoExt = ext; window.__tsVideo = blob; $('st_out').src = URL.createObjectURL(blob); $('st_outbox').hidden = false; step(5);
    setSt('Video ready (' + ext.toUpperCase() + ', ' + (blob.size / 1e6).toFixed(1) + ' MB). Download it with the upload pack.', 'g');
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
  return 'TITLE\n' + (P.best_title || P.titles[0]) + '\n\nOTHER TITLES\n' + P.titles.join('\n') + '\n\nDESCRIPTION\n' + (P.description || '') + (ch ? '\n\nChapters\n' + ch : '') + '\n\n' + (P.hashtags || []).join(' ') +
    '\n\nTAGS\n' + (P.tags || []).join(', ') + '\n\nTHUMBNAIL TEXT\n' + (P.thumbnail_text || []).join(' | ') + '\n\nTHUMBNAIL PROMPTS\n' + (P.thumbnail_prompts || []).join('\n\n') +
    '\n\nSETTINGS\nAudience: not made for kids\nAltered or synthetic content: Yes (AI voice and images)\nPaid promotion: No' + '\n\nFACTS TO DOUBLE-CHECK\n' + (P.facts_to_check || []).map(x => '- ' + x).join('\n');
}
function renderUpload(){ $('st_upload').value = uploadText(); }
async function exportZip(){
  if (!window.JSZip) { setSt('ZIP tool is still loading. Try again in a few seconds.', 'w'); return; }
  const z = new JSZip(), name = (P.best_title || 'video').replace(/[^\w\- ]+/g, '').trim().slice(0, 50) || 'video';
  z.file('upload.txt', uploadText());
  z.file('script.txt', P.scenes.map(s => s.text).join('\n\n'));
  z.file('scenes.csv', 'scene,start,end,text,image_prompt\n' + P.scenes.map((s, i) => [s.n, P.sceneTimes?.[i]?.start?.toFixed(2) ?? '', P.sceneTimes?.[i]?.end?.toFixed(2) ?? '', s.text, s.prompt].map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\n'));
  z.file('image-prompts.txt', P.scenes.map(s => String(s.n).padStart(3, '0') + '  ' + s.prompt).join('\n\n'));
  z.file('voice-prompt.txt', 'Voice: ' + P.voice + '\nStyle: ' + P.vstyle + '\n\n' + P.scenes.map(s => s.text).join(' '));
  if (P.sceneTimes) z.file('subtitles.srt', P.scenes.map((s, i) => { const f = x => { const ms = Math.round(x * 1000); return new Date(ms).toISOString().substr(11, 12).replace('.', ','); }; return (i + 1) + '\n' + f(P.sceneTimes[i].start) + ' --> ' + f(P.sceneTimes[i].end) + '\n' + s.text + '\n'; }).join('\n'));
  if (AUDIO) z.file('voice.wav', wav(AUDIO.pcm, AUDIO.rate));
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
  renderTimes(); renderUpload();
}
function renderTimes(){ if (!P.sceneTimes) return; document.querySelectorAll('#st_scenes .scene').forEach((el, i) => { const t = P.sceneTimes[i]; if (t) el.querySelector('.stime').textContent = 'Scene ' + (i + 1) + ' · ' + tc(t.start) + ' – ' + tc(t.end); }); }

// ---------- settings: Gemini key ----------
async function testGKey(){
  $('gkMsg').textContent = 'Testing…';
  try { const m = await loadModels(); $('gkMsg').innerHTML = '<span class="pill g">Key works: ' + m.text.length + ' text, ' + m.tts.length + ' voice, ' + m.image.length + ' image models</span>'; }
  catch (e) { $('gkMsg').innerHTML = '<span class="pill b">' + esc(e.message) + '</span>'; }
}

// ---------- wiring ----------
window.tsStudioSeed = d => { seed(d); };
function init(){
  $('st_niche').innerHTML = Object.keys(PLAYBOOKS).map(k => '<option>' + esc(k) + '</option>').join('');
  $('st_voice').innerHTML = VOICES.map(v => '<option>' + v + '</option>').join('');
  const last = S.get('studio_form', null);
  if (last) { ['st_niche','st_idea','st_ref','st_len','st_sec','st_lang','st_voice','st_vstyle','st_look','st_res'].forEach(id => { if (last[id] != null && $(id)) $(id).value = last[id]; }); }
  else onNiche();
  $('st_niche').addEventListener('change', () => onNiche());
  document.querySelectorAll('#v-studio input, #v-studio select, #v-studio textarea').forEach(el => el.addEventListener('change', () => {
    const f = {}; ['st_niche','st_idea','st_ref','st_len','st_sec','st_lang','st_voice','st_vstyle','st_look','st_res'].forEach(id => f[id] = $(id).value); S.set('studio_form', f); }));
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
  $('st_zip').addEventListener('click', exportZip);
  $('st_copyAll').addEventListener('click', async e => { try { await navigator.clipboard.writeText(P.scenes.map(s => String(s.n).padStart(3, '0') + '  ' + s.prompt).join('\n\n')); e.target.textContent = 'Copied'; } catch (x) { e.target.textContent = 'Copy failed'; } });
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
