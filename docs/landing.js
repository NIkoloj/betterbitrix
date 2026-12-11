const panels = [...document.querySelectorAll(".visual-panel")];
  function openPanel(id) {
    const panel = document.querySelector(id);
    if (!panels.includes(panel)) return;
    for (const candidate of panels) candidate.open = candidate === panel;
    panel.scrollIntoView({block:"start"});
    panel.querySelector("summary").focus({preventScroll:true});
  }
  for (const a of document.querySelectorAll("[data-disclose]")) a.addEventListener("click", event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openPanel(a.dataset.disclose);
  });
  for (const panel of panels) panel.querySelector("summary").addEventListener("click", () => {
    if (!panel.open) for (const other of panels) if(other!==panel) other.open=false;
  });
  const zoom = document.querySelector(".zoom-shot");
  for (const button of document.querySelectorAll(".capture button")) button.addEventListener("click", () => {
    const source=button.querySelector("img");
    zoom.querySelector("img").src=source.src;
    zoom.querySelector("img").alt=source.alt;
    zoom.querySelector("#shot-heading").textContent=button.closest("figure").querySelector("figcaption span").textContent;
    zoom.showModal();
  });
  if (["#visual-scripts","#visual-window"].includes(location.hash)) openPanel(location.hash);
