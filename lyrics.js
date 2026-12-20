(() => {
  const client = () => window.sonoraSupabase;
  const $ = id => document.getElementById(id);
  const releaseSelect = $("lyricsRelease"), editor = $("lyricsText"), preview = $("lyricsPreview");
  const library = $("lyricsLibrary"), saveButton = $("lyricsSaveButton"), audio = $("lyricsAudio");
  let releases = [], savedLyrics = [], currentUser = null, loadedReleaseId = "", loading = false;
  let audioUrl = "", syncLines = [], syncTimes = [], activeLine = 0, selectedLine = -1, lastPreviewActive = -2;

  function parseLines(value) {
    return value.split(/\r?\n/).map(raw => {
      if (!raw.trim()) return null;
      const m = raw.match(/^\s*\[(\d{2,}):(\d{2})(?:[.:](\d{1,3}))?\]\s*(.*)$/);
      if (!m) return {text:raw.trim(),time:null,seconds:null};
      const ms = (m[3] || "0").padEnd(3,"0").slice(0,3);
      return {text:m[4].trim(),time:m[1]+":"+m[2]+(m[3]?"."+m[3]:""),seconds:Number(m[1])*60+Number(m[2])+Number(ms)/1000};
    }).filter(Boolean);
  }
  function timeTag(sec) {
    sec=Math.max(0,Number(sec)||0);
    const m=Math.floor(sec/60), s=Math.floor(sec%60), ms=Math.floor((sec-Math.floor(sec))*1000);
    return "["+String(m).padStart(2,"0")+":"+String(s).padStart(2,"0")+"."+String(ms).padStart(3,"0")+"]";
  }
  function formatClock(sec) {
    sec=Math.max(0,Number(sec)||0);
    return Math.floor(sec/60)+":"+String(Math.floor(sec%60)).padStart(2,"0");
  }
  function updateCount() {
    $("lyricsCount").textContent=editor.value.split(/\r?\n/).filter(x=>x.trim()).length+" строк · "+editor.value.length+" символов";
  }
  function setStatus(message,error=false) {
    $("lyricsSaveState").textContent=message;
    $("lyricsSaveState").style.color=error?"#ff9999":"#8cecdf";
  }
  function renderPreview() {
    const lines=parseLines(editor.value);
    if(!lines.length){preview.innerHTML='<div class="lyrics-preview-empty"><span>♫</span><b>Твой текст появится здесь</b><small>Добавь строки слева, чтобы увидеть предпросмотр.</small></div>';return;}
    preview.replaceChildren();
    lines.forEach(line=>{
      const item=document.createElement("div");item.className="lyric-line "+(line.time?"has-time":"untimed");
      if(line.time){const time=document.createElement("span");time.className="lyric-time";time.textContent=line.time;item.append(time);}
      const text=document.createElement("span");text.textContent=line.text||"…";item.append(text);preview.append(item);
    });
  }
  function rebuildSyncLines(preserve=true) {
    const parsed=parseLines(editor.value), oldText=syncLines.slice(), oldTimes=syncTimes.slice();
    syncLines=parsed.map(x=>x.text);
    syncTimes=syncLines.map((line,i)=>{
      if(preserve && oldText[i]===line && oldTimes[i]!=null) return oldTimes[i];
      return parsed[i].seconds!=null?parsed[i].seconds:null;
    });
    activeLine=Math.min(activeLine,syncLines.length);
    selectedLine=selectedLine>=0?Math.min(selectedLine,syncLines.length-1):-1;
    renderSyncLines();
  }
  function renderSyncLines(scrollIndex) {
    const root=$("lyricsSyncLines");root.replaceChildren();
    if(!syncLines.length){const empty=document.createElement("div");empty.className="sync-empty";empty.textContent="Добавь текст, чтобы начать синхронизацию.";root.append(empty);return;}
    syncLines.forEach((line,i)=>{
      const row=document.createElement("button");row.type="button";
      row.className="sync-line"+(i===activeLine?" current":"")+(i===selectedLine?" chosen":"")+(syncTimes[i]!=null?" marked":"");
      const time=document.createElement("span");time.className="sync-line-time";time.textContent=syncTimes[i]!=null?timeTag(syncTimes[i]):"—";
      const text=document.createElement("span");text.className="sync-line-copy";text.textContent=line||"…";
      const number=document.createElement("small");number.textContent=String(i+1).padStart(2,"0");
      row.append(number,time,text);row.addEventListener("click",()=>{selectedLine=i;activeLine=i;renderSyncLines(i);});
      root.append(row);
    });
    const target=typeof scrollIndex==="number"?scrollIndex:activeLine;
    if(root.children[target]) root.children[target].scrollIntoView({block:"nearest",behavior:"smooth"});
  }
  function markLine() {
    if(!audio.src){setStatus("Сначала добавь аудиофайл",true);return;}
    if(!syncLines.length){setStatus("Сначала добавь текст песни",true);return;}
    let index=selectedLine>=0?selectedLine:activeLine;
    if(index>=syncLines.length){setStatus("Все строки уже отмечены",true);return;}
    syncTimes[index]=audio.currentTime||0;
    selectedLine=-1;activeLine=Math.min(index+1,syncLines.length);
    renderSyncLines(activeLine);
    updateEditorFromSync();
  }
  function updateEditorFromSync() {
    editor.value=syncLines.map((line,i)=>(syncTimes[i]!=null?timeTag(syncTimes[i]):"")+line).join("\n");
    updateCount();renderPreview();setStatus("Есть несохранённые изменения");
  }
  function clearAudio() {
    audio.pause();audio.removeAttribute("src");audio.load();
    if(audioUrl){URL.revokeObjectURL(audioUrl);audioUrl="";}
    $("lyricsAudioName").textContent="WAV, MP3, M4A и другие аудиофайлы · до 50 МБ";
    $("lyricsTrackLabel").textContent="Аудио не загружено";updateAudioUI();
  }
  function updateAudioUI() {
    const dur=Number.isFinite(audio.duration)?audio.duration:0,cur=audio.currentTime||0;
    $("lyricsAudioClock").textContent=formatClock(cur)+" / "+formatClock(dur);
    $("lyricsSeek").value=dur?String(Math.round(cur/dur*1000)):0;
    $("lyricsPlayButton").textContent=audio.paused?"▶":"Ⅱ";
    const lines=parseLines(editor.value);
    let active=-1;
    lines.forEach((line,i)=>{if(line.seconds!=null&&cur>=line.seconds)active=i;});
    const nodes=preview.querySelectorAll(".lyric-line");
    nodes.forEach((node,i)=>node.classList.toggle("playback-active",i===active));
    if(active!==lastPreviewActive){
      lastPreviewActive=active;
      if(active>=0&&nodes[active]&&audio.paused===false)nodes[active].scrollIntoView({block:"nearest",behavior:"auto"});
    }
  }
  function setAudio(file) {
    if(!file)return;
    if(file.size>50*1024*1024){setStatus("Аудиофайл должен быть не больше 50 МБ",true);$("lyricsAudioFile").value="";return;}
    if(!file.type.startsWith("audio/")&&!/\.(wav|mp3|m4a|flac|ogg|aac)$/i.test(file.name)){setStatus("Выбери аудиофайл WAV, MP3, M4A, FLAC или OGG",true);return;}
    clearAudio();audioUrl=URL.createObjectURL(file);audio.src=audioUrl;audio.load();
    $("lyricsAudioName").textContent=file.name;$("lyricsTrackLabel").textContent=file.name;setStatus("Аудио загружено · можно начинать синхронизацию");
  }
  function importTimedFile(file) {
    if(!file)return;
    const reader=new FileReader();
    reader.onload=()=>{
      const raw=String(reader.result||"");let imported=[];
      if(/<tt[\s>]/i.test(raw)||/<p[\s>]/i.test(raw)){
        try {
          const doc=new DOMParser().parseFromString(raw,"application/xml");
          if(doc.querySelector("parsererror"))throw new Error("invalid xml");
          imported=[...doc.getElementsByTagNameNS("*","p")].map(p=>{
            const begin=p.getAttribute("begin"), text=p.textContent.trim();
            if(!begin||!text)return null;
            const seconds=parseTimestamp(begin);return seconds==null?null:{text,seconds};
          }).filter(Boolean);
        } catch(e){setStatus("Не удалось прочитать TTML. Проверь файл.",true);return;}
      } else imported=parseLines(raw).filter(x=>x.text).map(x=>({text:x.text,seconds:x.seconds}));
      if(!imported.length){setStatus("В файле не найден текст или таймкоды",true);return;}
      syncLines=imported.map(x=>x.text);syncTimes=imported.map(x=>x.seconds);
      activeLine=syncTimes.findIndex(x=>x==null);if(activeLine<0)activeLine=syncLines.length;selectedLine=-1;
      updateEditorFromSync();renderSyncLines();
      setStatus("Импортировано строк: "+imported.length);
    };
    reader.readAsText(file,"utf-8");
  }
  function parseTimestamp(value) {
    if(!value)return null;
    if(/^\d+(?:\.\d+)?s$/.test(value))return parseFloat(value);
    const m=value.match(/^(?:(\d+):)?(\d{2}):(\d{2})(?:\.(\d+))?$/);
    return m?Number(m[1]||0)*3600+Number(m[2])*60+Number(m[3])+Number("0."+(m[4]||"0")):null;
  }
  function exportLRC() {
    if(!syncLines.length){setStatus("Сначала добавь текст песни",true);return;}
    const missing=syncTimes.findIndex(x=>x==null);
    if(missing>=0){setStatus("Не указан таймкод для строки №"+(missing+1),true);return;}
    const content=syncLines.map((line,i)=>timeTag(syncTimes[i])+line).join("\n")+"\n";
    const blob=new Blob([content],{type:"text/plain;charset=utf-8"}),url=URL.createObjectURL(blob);
    const a=document.createElement("a");a.href=url;a.download="sonora-lyrics.lrc";document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
  }
  async function loadLyricsForRelease(id) {
    const api=client();
    if(!api||!currentUser||!id){editor.value="";rebuildSyncLines(false);updateCount();renderPreview();return;}
    const {data,error}=await api.from("artist_lyrics").select("id,release_id,lyrics,updated_at").eq("release_id",id).eq("user_id",currentUser.id).maybeSingle();
    if(error){setStatus("Не удалось загрузить текст",true);return;}
    editor.value=data?.lyrics||"";loadedReleaseId=id;rebuildSyncLines(false);updateCount();renderPreview();
    setStatus(data?"Сохранённый текст загружен":"Для этого релиза ещё нет текста");
  }
  async function loadAll() {
    const api=client();if(!api)return;
    const {data:userData}=await api.auth.getUser();currentUser=userData?.user||null;if(!currentUser)return;
    const {data,error}=await api.from("release_submissions").select("id,track_title,artist_name,status,release_type").eq("user_id",currentUser.id).order("created_at",{ascending:false});
    if(error){releaseSelect.innerHTML='<option value="">Не удалось загрузить релизы</option>';library.innerHTML='<div class="lyrics-library-empty">Ошибка загрузки. Попробуй обновить страницу.</div>';return;}
    releases=data||[];releaseSelect.replaceChildren();
    if(!releases.length)releaseSelect.add(new Option("Сначала отправь релиз в SonoraLab",""));
    else {releaseSelect.add(new Option("Выбери песню…",""));releases.forEach(r=>releaseSelect.add(new Option((r.track_title||"Без названия")+" · "+(r.artist_name||"Артист"),r.id)));}
    const {data:rows,error:lyricError}=await api.from("artist_lyrics").select("id,release_id,lyrics,updated_at").eq("user_id",currentUser.id).order("updated_at",{ascending:false});
    if(lyricError){library.innerHTML='<div class="lyrics-library-empty">Не удалось загрузить список текстов.</div>';return;}
    savedLyrics=rows||[];renderLibrary();
    if(loadedReleaseId&&releases.some(r=>r.id===loadedReleaseId))releaseSelect.value=loadedReleaseId;
  }
  function renderLibrary() {
    library.replaceChildren();
    if(!savedLyrics.length){const empty=document.createElement("div");empty.className="lyrics-library-empty";empty.textContent="Пока нет сохранённых текстов. Выбери релиз и добавь первый текст.";library.append(empty);return;}
    savedLyrics.forEach(row=>{
      const release=releases.find(r=>r.id===row.release_id),item=document.createElement("div");item.className="lyrics-library-item";
      const icon=document.createElement("div");icon.className="lyrics-library-icon";icon.textContent="≡";
      const copy=document.createElement("div");copy.className="lyrics-library-copy";
      const title=document.createElement("b");title.textContent=release?.track_title||"Текст песни";
      const meta=document.createElement("small");meta.textContent=(release?.artist_name||"Мой релиз")+" · "+parseLines(row.lyrics||"").length+" строк";
      const open=document.createElement("button");open.type="button";open.textContent="Открыть";
      open.addEventListener("click",async()=>{releaseSelect.value=row.release_id;await loadLyricsForRelease(row.release_id);editor.focus();});
      copy.append(title,meta);item.append(icon,copy,open);library.append(item);
    });
  }
  async function saveLyrics() {
    if(loading)return;
    const api=client(),releaseId=releaseSelect.value;
    if(!currentUser||!api){setStatus("Войди в аккаунт, чтобы сохранить",true);return;}
    if(!releaseId){setStatus("Сначала выбери свой релиз",true);return;}
    if(!editor.value.trim()){setStatus("Добавь текст песни перед сохранением",true);return;}
    if(!releases.some(r=>r.id===releaseId)){setStatus("Этот релиз не найден в твоём кабинете",true);return;}
    loading=true;saveButton.disabled=true;saveButton.textContent="Сохраняем…";
    const {error}=await api.from("artist_lyrics").upsert({release_id:releaseId,user_id:currentUser.id,lyrics:editor.value.trim(),updated_at:new Date().toISOString()},{onConflict:"release_id"});
    loading=false;saveButton.disabled=false;saveButton.textContent="Сохранить текст";
    if(error){setStatus("Ошибка сохранения: "+error.message,true);return;}
    loadedReleaseId=releaseId;setStatus("Сохранено · "+new Date().toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"}));
    await loadAll();releaseSelect.value=releaseId;
  }
  releaseSelect.addEventListener("change",()=>loadLyricsForRelease(releaseSelect.value));
  editor.addEventListener("input",()=>{updateCount();renderPreview();rebuildSyncLines(false);setStatus("Есть несохранённые изменения");});
  $("lyricsPreviewButton").addEventListener("click",renderPreview);
  saveButton.addEventListener("click",saveLyrics);
  $("lyricsReloadButton").addEventListener("click",loadAll);
  $("lyricsAudioFile").addEventListener("change",e=>setAudio(e.target.files?.[0]));
  $("lyricsImportFile").addEventListener("change",e=>importTimedFile(e.target.files?.[0]));
  $("lyricsPlayButton").addEventListener("click",()=>{if(!audio.src){setStatus("Сначала добавь аудиофайл",true);return;}if(audio.paused)audio.play().catch(()=>setStatus("Не удалось запустить аудио",true));else audio.pause();});
  $("lyricsSeek").addEventListener("input",e=>{if(Number.isFinite(audio.duration))audio.currentTime=audio.duration*(Number(e.target.value)/1000);});
  $("lyricsBackButton").addEventListener("click",()=>audio.currentTime=Math.max(0,audio.currentTime-5));
  $("lyricsForwardButton").addEventListener("click",()=>audio.currentTime=Math.min(audio.duration||Infinity,audio.currentTime+5));
  $("lyricsPlaybackRate").addEventListener("change",e=>audio.playbackRate=Number(e.target.value)||1);
  $("lyricsMarkButton").addEventListener("click",markLine);
  $("lyricsUndoButton").addEventListener("click",()=>{
    const i=selectedLine>=0?selectedLine:Math.min(activeLine,syncLines.length-1);
    if(i<0)return;syncTimes[i]=null;activeLine=i;selectedLine=i;renderSyncLines(i);updateEditorFromSync();
  });
  $("lyricsClearTimesButton").addEventListener("click",()=>{syncTimes=syncLines.map(()=>null);activeLine=0;selectedLine=-1;renderSyncLines(0);updateEditorFromSync();});
  $("lyricsExportButton").addEventListener("click",exportLRC);
  audio.addEventListener("timeupdate",updateAudioUI);audio.addEventListener("loadedmetadata",updateAudioUI);
  audio.addEventListener("play",updateAudioUI);audio.addEventListener("pause",updateAudioUI);audio.addEventListener("ended",updateAudioUI);
  document.addEventListener("keydown",e=>{
    if(e.code!=="Space"||e.repeat||!document.body.classList.contains("authenticated"))return;
    if(!document.getElementById("view-lyrics").classList.contains("active"))return;
    const tag=(document.activeElement?.tagName||"").toLowerCase();
    const focusedId=document.activeElement?.id||"";
    if(["input","textarea","select"].includes(tag))return;
    if(tag==="button"&&focusedId!=="lyricsMarkButton")return;
    e.preventDefault();markLine();
  });
  document.querySelector('[data-view="lyrics"]')?.addEventListener("click",()=>{if(!currentUser)loadAll();});
  window.addEventListener("sonora:authenticated",loadAll);
  document.addEventListener("DOMContentLoaded",()=>{if(document.body.classList.contains("authenticated"))loadAll();});
  const observer=new MutationObserver(()=>{if(document.body.classList.contains("authenticated")&&!currentUser)loadAll();});
  observer.observe(document.body,{attributes:true,attributeFilter:["class"]});
  updateCount();renderPreview();rebuildSyncLines(false);updateAudioUI();
})();