(function () {
  "use strict";
  var root = document.documentElement;
  var themeButton = document.querySelector("[data-theme-toggle]");
  function updateThemeLabel() {
    if (themeButton) themeButton.setAttribute("aria-label", root.dataset.theme === "dark" ? "切换至浅色模式" : "切换至深色模式");
  }
  if (themeButton) {
    updateThemeLabel();
    themeButton.addEventListener("click", function () {
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem("theme", root.dataset.theme); } catch (error) { /* The current page still works. */ }
      updateThemeLabel();
    });
  }
  if (window.matchMedia) {
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function (event) {
      var saved;
      try { saved = localStorage.getItem("theme"); } catch (error) { /* Follow the device. */ }
      if (saved !== "light" && saved !== "dark") {
        root.dataset.theme = event.matches ? "dark" : "light";
        updateThemeLabel();
      }
    });
  }
  var menuButton = document.querySelector("[data-menu-toggle]");
  var navigation = document.getElementById("allen-navigation");
  function closeSections(except) {
    if (!navigation) return;
    navigation.querySelectorAll("details[open]").forEach(function (group) {
      if (group !== except) group.open = false;
    });
  }
  function closeMenu() {
    if (!menuButton || !navigation) return;
    closeSections();
    navigation.classList.remove("is-open");
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-label", "展开导航菜单");
  }
  if (menuButton && navigation) {
    menuButton.hidden = false;
    menuButton.addEventListener("click", function (event) {
      var open = menuButton.getAttribute("aria-expanded") !== "true";
      navigation.classList.toggle("is-open", open);
      menuButton.setAttribute("aria-expanded", String(open));
      menuButton.setAttribute("aria-label", open ? "收起导航菜单" : "展开导航菜单");
      if (!open) closeSections();
      else if (event.detail === 0) navigation.querySelector("summary, a")?.focus();
    });
    navigation.querySelectorAll("a").forEach(function (link) { link.addEventListener("click", closeMenu); });
    document.addEventListener("click", function (event) {
      if (!event.target.closest(".allen-header")) closeMenu();
      else closeSections(event.target.closest(".allen-nav-group"));
    });
    document.addEventListener("focusin", function (event) {
      if (!event.target.closest(".allen-header")) closeMenu();
      else if (event.target.matches(":focus-visible")) closeSections(event.target.closest(".allen-nav-group"));
    });
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      var section = navigation.querySelector("details[open]");
      if (section) {
        section.open = false;
        section.querySelector("summary").focus();
      } else if (menuButton.getAttribute("aria-expanded") === "true") {
        closeMenu();
        menuButton.focus();
      }
    });
  }
  var contactDialog = document.getElementById("wechat-modal");
  if (contactDialog && typeof contactDialog.showModal === "function") {
    document.querySelectorAll(".wechat-link, [data-wechat]").forEach(function (link) {
      link.addEventListener("click", function (event) { event.preventDefault(); if (!contactDialog.open) contactDialog.showModal(); });
    });
    contactDialog.querySelector("[data-close-dialog]").addEventListener("click", function () { contactDialog.close(); });
    contactDialog.addEventListener("click", function (event) {
      if (event.target !== contactDialog) return;
      var box = contactDialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) contactDialog.close();
    });
  }
  var search = document.querySelector("[data-resource-search]");
  if (search) {
    var searchable = Array.from(document.querySelectorAll("[data-searchable]"));
    var count = document.querySelector("[data-search-count]");
    var empty = document.querySelector("[data-search-empty]");
    function filterResources() {
      var terms = search.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
      var matches = 0;
      searchable.forEach(function (card) {
        var text = card.textContent.toLocaleLowerCase();
        var visible = terms.every(function (term) { return text.includes(term); });
        card.hidden = !visible;
        if (visible) matches++;
      });
      if (count) count.textContent = "显示 " + matches + " / " + searchable.length + " 个主题";
      if (empty) empty.hidden = matches !== 0;
    }
    search.addEventListener("input", filterResources);
    filterResources();
  }
}());
