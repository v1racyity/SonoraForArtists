(() => {
  const client = () => window.sonoraSupabase;
  const $ = id => document.getElementById(id);
  const releaseSelect = $("lyricsRelease");
  const editor = $("lyricsText");
  const preview = $("lyricsPreview");
  const library = $("lyricsLibrary");
  const saveButton = $("lyricsSaveButton");
  let releases = [];
  let savedLyrics = [];
  let currentUser = null;
  let loadedReleaseId = "";
  let loading = false;

  function parseLines(value) {
    return value.split(/\r?\n/).map(raw => {
      const match = raw.match(/^\s*\[(\d{2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)$/);
      if (!raw.trim()) return null;
      if (!match) return { text: raw.trim(), time: null, seconds: null };
      const fraction = (match[3] || "0").padEnd(3, "0").slice(0,3);
      const seconds = Number(match[1]) * 60 + Number(match[2]) + Number(fraction) / 1000;
      return { text: match[4].trim(), time: match[1] + ":" + match[2] + (match[3] ? "." + match[3] : ""), seconds };
    }).filter(Boolean);
  }
  function updateCount() {
    const lines = editor.value.split(/\r?\n/).filter(x => x.trim()).length;
    $("lyricsCount").textContent = lines + " строк · " + editor.value.length + " символов";
  }
  function renderPreview() {
    const lines = parseLines(editor.value);
    if (!lines.length) {
      preview.innerHTML = '<div class="lyrics-preview-empty"><span>♫</span><b>Твой текст появится здесь</b><small>Добавь строки слева, чтобы увидеть предпросмотр.</small></div>';
      return;
    }
    preview.replaceChildren();
    lines.forEach(line => {
      const item = document.createElement("div");
      item.className = "lyric-line " + (line.time ? "has-time" : "untimed");
      if (line.time) {
        const time = document.createElement("span");
        time.className = "lyric-time";
        time.textContent = line.time;
        item.append(time);
      }
      const text = document.createElement("span");
      text.textContent = line.text || "…";
      item.append(text);
      preview.append(item);
    });
  }
  function setStatus(text, error=false) {
    $("lyricsSaveState").textContent = text;
    $("lyricsSaveState").style.color = error ? "#ff9999" : "#8cecdf";
  }
  async function loadLyricsForRelease(id) {
    const api = client();
    if (!api || !currentUser || !id) { editor.value = ""; updateCount(); renderPreview(); return; }
    const { data, error } = await api.from("artist_lyrics").select("id,release_id,lyrics,updated_at").eq("release_id", id).eq("user_id", currentUser.id).maybeSingle();
    if (error) { setStatus("Не удалось загрузить текст", true); return; }
    editor.value = data?.lyrics || "";
    loadedReleaseId = id;
    updateCount();
    renderPreview();
    setStatus(data ? "Сохранённый текст загружен" : "Для этого релиза ещё нет текста");
  }
  async function loadAll() {
    const api = client();
    if (!api) return;
    const { data: userData } = await api.auth.getUser();
    currentUser = userData?.user || null;
    if (!currentUser) return;
    const { data, error } = await api.from("release_submissions").select("id,track_title,artist_name,status,release_type").eq("user_id", currentUser.id).order("created_at", {ascending:false});
    if (error) {
      releaseSelect.innerHTML = '<option value="">Не удалось загрузить релизы</option>';
      library.innerHTML = '<div class="lyrics-library-empty">Ошибка загрузки. Попробуй обновить страницу.</div>';
      return;
    }
    releases = data || [];
    releaseSelect.replaceChildren();
    if (!releases.length) {
      releaseSelect.add(new Option("Сначала отправь релиз в SonoraLab", ""));
    } else {
      releaseSelect.add(new Option("Выбери песню…", ""));
      releases.forEach(r => releaseSelect.add(new Option((r.track_title || "Без названия") + " · " + (r.artist_name || "Артист"), r.id)));
    }
    const { data: lyricRows, error: lyricError } = await api.from("artist_lyrics").select("id,release_id,lyrics,updated_at").eq("user_id", currentUser.id).order("updated_at", {ascending:false});
    if (lyricError) {
      library.innerHTML = '<div class="lyrics-library-empty">Не удалось загрузить список текстов.</div>';
      return;
    }
    savedLyrics = lyricRows || [];
    renderLibrary();
    if (loadedReleaseId && releases.some(r => r.id === loadedReleaseId)) releaseSelect.value = loadedReleaseId;
  }
  function renderLibrary() {
    library.replaceChildren();
    if (!savedLyrics.length) {
      const empty = document.createElement("div");
      empty.className = "lyrics-library-empty";
      empty.textContent = "Пока нет сохранённых текстов. Выбери релиз и добавь первый текст.";
      library.append(empty);
      return;
    }
    savedLyrics.forEach(row => {
      const release = releases.find(r => r.id === row.release_id);
      const item = document.createElement("div");
      item.className = "lyrics-library-item";
      const icon = document.createElement("div"); icon.className = "lyrics-library-icon"; icon.textContent = "≡";
      const copy = document.createElement("div"); copy.className = "lyrics-library-copy";
      const title = document.createElement("b"); title.textContent = release?.track_title || "Текст песни";
      const meta = document.createElement("small"); meta.textContent = (release?.artist_name || "Мой релиз") + " · " + parseLines(row.lyrics || "").length + " строк";
      const edit = document.createElement("button"); edit.type = "button"; edit.textContent = "Открыть";
      edit.addEventListener("click", async () => { releaseSelect.value = row.release_id; await loadLyricsForRelease(row.release_id); editor.focus(); });
      copy.append(title, meta); item.append(icon, copy, edit); library.append(item);
    });
  }
  async function saveLyrics() {
    if (loading) return;
    const api = client();
    const releaseId = releaseSelect.value;
    if (!currentUser || !api) { setStatus("Войди в аккаунт, чтобы сохранить", true); return; }
    if (!releaseId) { setStatus("Сначала выбери свой релиз", true); return; }
    if (!editor.value.trim()) { setStatus("Добавь текст песни перед сохранением", true); return; }
    const selected = releases.find(r => r.id === releaseId);
    if (!selected) { setStatus("Этот релиз не найден в твоём кабинете", true); return; }
    loading = true; saveButton.disabled = true; saveButton.textContent = "Сохраняем…";
    const { error } = await api.from("artist_lyrics").upsert({
      release_id: releaseId,
      user_id: currentUser.id,
      lyrics: editor.value.trim(),
      updated_at: new Date().toISOString()
    }, { onConflict: "release_id" });
    loading = false; saveButton.disabled = false; saveButton.textContent = "Сохранить текст";
    if (error) { setStatus("Ошибка сохранения: " + error.message, true); return; }
    loadedReleaseId = releaseId;
    setStatus("Сохранено · " + new Date().toLocaleTimeString("ru-RU", {hour:"2-digit",minute:"2-digit"}));
    await loadAll();
    releaseSelect.value = releaseId;
  }
  releaseSelect.addEventListener("change", () => loadLyricsForRelease(releaseSelect.value));
  editor.addEventListener("input", () => { updateCount(); renderPreview(); setStatus("Есть несохранённые изменения"); });
  $("lyricsPreviewButton").addEventListener("click", renderPreview);
  saveButton.addEventListener("click", saveLyrics);
  $("lyricsReloadButton").addEventListener("click", loadAll);
  document.querySelector('[data-view="lyrics"]')?.addEventListener("click", () => { if (!currentUser) loadAll(); });
  window.addEventListener("sonora:authenticated", loadAll);
  document.addEventListener("DOMContentLoaded", () => { if (document.body.classList.contains("authenticated")) loadAll(); });
  const observer = new MutationObserver(() => { if (document.body.classList.contains("authenticated") && !currentUser) loadAll(); });
  observer.observe(document.body, {attributes:true,attributeFilter:["class"]});
  updateCount();
})();