// Apply an explicit preference before the stylesheet paints. System is the CSS default.
try {
  const mode = localStorage.getItem("catalogue.mode");
  if (mode === "dark" || mode === "light")
    document.documentElement.dataset.theme = mode;
} catch {
  // Private browsing can block storage.
}
