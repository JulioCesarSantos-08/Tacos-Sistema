if ("serviceWorker" in navigator && (location.protocol === "https:" || ["localhost", "127.0.0.1"].includes(location.hostname))) {
  window.addEventListener("load", () => navigator.serviceWorker.register(new URL("../service-worker.js", import.meta.url), {scope: "../"}).catch(error => console.warn("PWA:", error)));
}
