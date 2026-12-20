(() => {
  const views = [...document.querySelectorAll(".view")];
  const navItems = [...document.querySelectorAll("[data-view]")];
  const crumb = document.getElementById("pageCrumb");
  const sidebar = document.getElementById("sidebar");
  const labels = {overview:"Обзор",releases:"Мои релизы",upload:"Загрузить релиз",lyrics:"Тексты песен",analytics:"Статистика",finance:"Финансы",profile:"Профиль артиста",support:"Поддержка"};
  function showView(name) {
    if (!labels[name]) return;
    views.forEach(view => view.classList.toggle("active", view.id === "view-" + name));
    navItems.forEach(item => item.classList.toggle("active", item.dataset.view === name));
    crumb.textContent = labels[name];
    sidebar.classList.remove("open");
    window.scrollTo({top:0,behavior:"smooth"});
  }
  document.querySelectorAll("[data-view]").forEach(item => item.addEventListener("click", () => showView(item.dataset.view)));
  document.querySelectorAll("[data-go]").forEach(item => item.addEventListener("click", () => showView(item.dataset.go)));
  document.getElementById("menuToggle")?.addEventListener("click", () => sidebar.classList.toggle("open"));
  document.getElementById("accountButton")?.addEventListener("click", () => {
    showView("profile");
  });
})();