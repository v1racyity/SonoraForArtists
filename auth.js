(() => {
  const config = window.SONORA_SUPABASE_CONFIG;
  const gate = document.getElementById("authGate");
  if (!window.supabase || !config?.url || !config?.publishableKey) {
    document.getElementById("authMessage").textContent = "Не удалось загрузить подключение. Обнови страницу позже.";
    return;
  }
  const client = window.supabase.createClient(config.url, config.publishableKey);
  window.sonoraSupabase = client;
  let mode = "login";
  const form = document.getElementById("authForm");
  const nameField = document.getElementById("artistNameField");
  const title = document.getElementById("authTitle");
  const description = document.getElementById("authDescription");
  const submit = document.getElementById("authSubmit");
  const switchText = document.getElementById("authSwitchText");
  const switchButton = document.getElementById("authSwitch");
  const message = document.getElementById("authMessage");
  const email = document.getElementById("authEmail");
  const password = document.getElementById("authPassword");
  const artistName = document.getElementById("authArtistName");
  function setMessage(text, isError=false) {
    message.textContent = text;
    message.classList.toggle("error", isError);
  }
  function setMode(next) {
    mode = next;
    const register = mode === "register";
    nameField.classList.toggle("hidden", !register);
    artistName.required = register;
    title.innerHTML = register ? 'Создай свой аккаунт<span class="accent">.</span>' : 'С возвращением<span class="accent">.</span>';
    description.textContent = register ? "Зарегистрируйся, чтобы управлять своей музыкой в SONORA." : "Войди, чтобы управлять своей музыкой и релизами.";
    submit.textContent = register ? "Создать аккаунт" : "Войти в кабинет";
    switchText.firstChild.textContent = register ? "Уже есть аккаунт? " : "Впервые в Sonora? ";
    switchButton.textContent = register ? "Войти" : "Создать аккаунт";
    password.autocomplete = register ? "new-password" : "current-password";
    setMessage("");
  }
  switchButton.addEventListener("click", () => setMode(mode === "login" ? "register" : "login"));
  form.addEventListener("submit", async event => {
    event.preventDefault();
    submit.disabled = true;
    submit.textContent = "Подожди…";
    setMessage("");
    try {
      if (mode === "register") {
        const name = artistName.value.trim();
        if (!name) throw new Error("Укажи имя артиста.");
        const { data, error } = await client.auth.signUp({
          email: email.value.trim(),
          password: password.value,
          options: { data: { artist_name: name }, emailRedirectTo: "https://v1racyity.github.io/SonoraForArtists/" }
        });
        if (error) throw error;
        if (data.session) {
          setMessage("Аккаунт создан. Открываем кабинет…");
          await activate(data.session);
        } else {
          setMessage("Почти готово! Проверь почту и подтверди адрес, затем войди в кабинет.");
        }
      } else {
        const { data, error } = await client.auth.signInWithPassword({
          email: email.value.trim(),
          password: password.value
        });
        if (error) throw error;
        await activate(data.session);
      }
    } catch (error) {
      setMessage(error.message || "Не удалось выполнить действие. Попробуй ещё раз.", true);
    } finally {
      submit.disabled = false;
      submit.textContent = mode === "register" ? "Создать аккаунт" : "Войти в кабинет";
    }
  });
  async function activate(session) {
    if (!session?.user) return;
    document.body.classList.add("authenticated");
    const displayName = session.user.user_metadata?.artist_name || session.user.email?.split("@")[0] || "Артист";
    const nameNode = document.querySelector(".account-copy strong");
    const avatar = document.querySelector(".account-row .avatar");
    if (nameNode) nameNode.textContent = displayName;
    if (avatar) avatar.textContent = displayName.slice(0,1).toUpperCase();
    setMessage("");
  }
  document.getElementById("logoutButton")?.addEventListener("click", async () => {
    const { error } = await client.auth.signOut();
    if (error) setMessage(error.message, true);
    document.body.classList.remove("authenticated");
    setMode("login");
  });
  client.auth.onAuthStateChange((_event, session) => {
    if (session?.user) activate(session);
    else document.body.classList.remove("authenticated");
  });
  client.auth.getSession().then(({data,error}) => {
    if (error) setMessage(error.message, true);
    if (data.session) activate(data.session);
    else document.body.classList.remove("authenticated");
  });
  setMode("login");
})();