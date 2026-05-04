const workspaceId = "workspace-demo";
const meetingId = "meeting-demo";
const socketUrl = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`;

const els = {
  agenda: document.querySelector("#agendaOverlay"),
  agendaParagraph: document.querySelector("#agendaParagraph"),
  agendaTitle: document.querySelector("#agendaTitle"),
  nameplate: document.querySelector("#nameplateOverlay"),
  nameplateColor: document.querySelector("#nameplateColor"),
  nameplateName: document.querySelector("#nameplateName"),
  nameplateMeta: document.querySelector("#nameplateMeta")
};

function connect() {
  const socket = new WebSocket(socketUrl);
  socket.addEventListener("open", () => {
    socket.send(JSON.stringify({ event: "client:hello", payload: { clientType: "overlay", workspaceId, meetingId } }));
  });
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.event === "overlay:state") renderState(message.payload);
    if (message.event === "overlay:agenda:changed") showAgenda(message.payload);
    if (message.event === "overlay:nameplate:show") showNameplate(message.payload);
    if (message.event === "overlay:nameplate:hide") hideNameplate();
    if (message.event === "overlay:clear-all") clearAll();
  });
  socket.addEventListener("close", () => setTimeout(connect, 800));
}

function renderState(liveState) {
  if (liveState.activeAgendaItem) {
    showAgenda(liveState.activeAgendaItem);
  } else {
    hideAgenda();
  }

  if (liveState.activeNameplate) {
    showNameplate(liveState.activeNameplate);
  } else {
    hideNameplate();
  }
}

function showAgenda(item) {
  if (!item) return hideAgenda();
  els.agendaParagraph.textContent = item.paragraphNumber;
  els.agendaTitle.textContent = item.title;
  els.agenda.classList.add("visible");
}

function hideAgenda() {
  els.agenda.classList.remove("visible");
}

function showNameplate(member) {
  if (!member) return hideNameplate();
  els.nameplate.style.setProperty("--party-color", member.color);
  els.nameplateName.textContent = member.name;
  els.nameplateMeta.textContent = `${member.party} - ${member.role}`;
  els.nameplate.classList.add("visible");
}

function hideNameplate() {
  els.nameplate.classList.remove("visible");
}

function clearAll() {
  hideAgenda();
  hideNameplate();
}

connect();
