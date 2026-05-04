const workspaceId = "workspace-demo";
const meetingId = "meeting-demo";
const socketUrl = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`;

const state = {
  socket: null,
  data: null,
  liveState: null
};

const els = {
  workspaceName: document.querySelector("#workspaceName"),
  socketStatus: document.querySelector("#socketStatus"),
  clearAll: document.querySelector("#clearAll"),
  agendaList: document.querySelector("#agendaList"),
  memberGrid: document.querySelector("#memberGrid"),
  activeAgendaLabel: document.querySelector("#activeAgendaLabel"),
  activeNameLabel: document.querySelector("#activeNameLabel")
};

async function init() {
  const response = await fetch("/api/bootstrap");
  state.data = await response.json();
  state.liveState = state.data.liveState;
  els.workspaceName.textContent = `${state.data.workspace.name} - ${state.data.meeting.title}`;
  render();
  connect();
}

function connect() {
  state.socket = new WebSocket(socketUrl);
  state.socket.addEventListener("open", () => {
    els.socketStatus.textContent = "Live";
    els.socketStatus.classList.add("connected");
    emit("client:hello", { clientType: "control", workspaceId, meetingId });
  });
  state.socket.addEventListener("close", () => {
    els.socketStatus.textContent = "Återansluter";
    els.socketStatus.classList.remove("connected");
    setTimeout(connect, 800);
  });
  state.socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.event === "control:state") {
      state.liveState = message.payload;
      render();
    }
  });
}

function emit(event, payload) {
  if (state.socket?.readyState === WebSocket.OPEN) {
    state.socket.send(JSON.stringify({ event, payload }));
  }
}

function render() {
  if (!state.data) return;
  renderAgenda();
  renderMembers();
  renderLiveLabels();
}

function renderAgenda() {
  els.agendaList.innerHTML = "";
  for (const item of state.data.agendaItems) {
    const button = document.createElement("button");
    button.className = "agenda-button";
    if (state.liveState?.activeAgendaItem?.id === item.id) button.classList.add("live");
    button.innerHTML = `<span class="paragraph">${item.paragraphNumber}</span>${item.title}`;
    button.addEventListener("click", () => {
      emit("control:agenda:activate", { workspaceId, meetingId, agendaItemId: item.id });
    });
    els.agendaList.append(button);
  }
}

function renderMembers() {
  els.memberGrid.innerHTML = "";
  for (const member of state.data.members) {
    const button = document.createElement("button");
    button.className = "member-button";
    button.style.setProperty("--party-color", member.color);
    if (state.liveState?.activeNameplate?.memberId === member.id) button.classList.add("live");
    button.innerHTML = `
      <span class="member-name">${member.name}</span>
      <span class="member-meta"><span>${member.party}</span><span>Plats ${member.seatNumber}</span></span>
    `;
    button.addEventListener("click", () => {
      emit("control:nameplate:toggle", { workspaceId, meetingId, memberId: member.id });
    });
    els.memberGrid.append(button);
  }
}

function renderLiveLabels() {
  const agenda = state.liveState?.activeAgendaItem;
  els.activeAgendaLabel.textContent = agenda ? `${agenda.paragraphNumber} live` : "Ingen live";
  els.activeAgendaLabel.classList.toggle("active", Boolean(agenda));

  const nameplate = state.liveState?.activeNameplate;
  els.activeNameLabel.textContent = nameplate ? `${nameplate.party} live` : "Ingen live";
  els.activeNameLabel.classList.toggle("active", Boolean(nameplate));
}

els.clearAll.addEventListener("click", () => {
  emit("control:clear-all", { workspaceId, meetingId });
});

init();
