import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const publicDir = join(__dirname, "public");

const demo = {
  workspace: {
    id: "workspace-demo",
    slug: "demo-kommun",
    name: "Demo kommun",
    logoUrl: "",
    primaryColor: "#0f766e",
    secondaryColor: "#e11d48"
  },
  meeting: {
    id: "meeting-demo",
    title: "Kommunfullmäktige",
    date: "2026-05-04"
  },
  agendaItems: [
    { id: "a1", paragraphNumber: "§ 12", title: "Upprop och val av justerare" },
    { id: "a2", paragraphNumber: "§ 13", title: "Årsredovisning 2025" },
    { id: "a3", paragraphNumber: "§ 14", title: "Detaljplan för stationsområdet" },
    { id: "a4", paragraphNumber: "§ 15", title: "Svar pa motion om tryggare skolvägar" }
  ],
  parties: [
    { id: "p1", shortName: "S", name: "Socialdemokraterna", color: "#ef4444" },
    { id: "p2", shortName: "M", name: "Moderaterna", color: "#2563eb" },
    { id: "p3", shortName: "C", name: "Centerpartiet", color: "#22c55e" },
    { id: "p4", shortName: "L", name: "Liberalerna", color: "#38bdf8" },
    { id: "p5", shortName: "V", name: "Vansterpartiet", color: "#b91c1c" },
    { id: "p6", shortName: "MP", name: "Miljöpartiet", color: "#16a34a" }
  ]
};

demo.members = [
  ["m1", "Anna Bergström", "p1", "ordförande", 1],
  ["m2", "Lars Nilsson", "p2", "vice ordförande", 2],
  ["m3", "Mina Haddad", "p3", "ledamot", 3],
  ["m4", "Erik Johansson", "p1", "ledamot", 4],
  ["m5", "Sara Lind", "p2", "ledamot", 5],
  ["m6", "Jonas Ek", "p4", "ledamot", 6],
  ["m7", "Karin Holm", "p5", "ledamot", 7],
  ["m8", "Nora Persson", "p6", "ledamot", 8],
  ["m9", "Oskar Ali", "p1", "ledamot", 9],
  ["m10", "Eva Sand", "p2", "ledamot", 10],
  ["m11", "Peter Lund", "p3", "ledamot", 11],
  ["m12", "Fatima Osman", "p1", "ersattare", 12]
].map(([id, name, partyId, role, seatNumber]) => {
  const party = demo.parties.find((item) => item.id === partyId);
  return { id, name, partyId, party: party.shortName, partyName: party.name, color: party.color, role, seatNumber };
});

const liveStates = new Map();
const sockets = new Set();

function stateKey(workspaceId, meetingId) {
  return `${workspaceId}:${meetingId}`;
}

function getLiveState(workspaceId = demo.workspace.id, meetingId = demo.meeting.id) {
  const key = stateKey(workspaceId, meetingId);
  if (!liveStates.has(key)) {
    liveStates.set(key, {
      workspaceId,
      meetingId,
      activeAgendaItem: null,
      activeNameplate: null,
      voteResult: null
    });
  }
  return liveStates.get(key);
}

function send(socket, event, payload) {
  if (socket.readyState === 1) {
    socket.write(encodeFrame(JSON.stringify({ event, payload })));
  }
}

function broadcast(workspaceId, meetingId, event, payload, audience = "all") {
  for (const socket of sockets) {
    if (socket.workspaceId !== workspaceId || socket.meetingId !== meetingId) continue;
    if (audience !== "all" && socket.clientType !== audience) continue;
    send(socket, event, payload);
  }
}

function publishState(workspaceId, meetingId) {
  const liveState = getLiveState(workspaceId, meetingId);
  broadcast(workspaceId, meetingId, "overlay:state", liveState, "overlay");
  broadcast(workspaceId, meetingId, "control:state", liveState, "control");
}

function handleClientEvent(socket, message) {
  if (message.event === "client:hello") {
    socket.clientType = message.payload?.clientType ?? "unknown";
    socket.workspaceId = message.payload?.workspaceId ?? demo.workspace.id;
    socket.meetingId = message.payload?.meetingId ?? demo.meeting.id;
    send(socket, socket.clientType === "overlay" ? "overlay:state" : "control:state", getLiveState(socket.workspaceId, socket.meetingId));
    return;
  }

  const workspaceId = message.payload?.workspaceId ?? socket.workspaceId ?? demo.workspace.id;
  const meetingId = message.payload?.meetingId ?? socket.meetingId ?? demo.meeting.id;
  const liveState = getLiveState(workspaceId, meetingId);

  if (message.event === "control:agenda:activate") {
    liveState.activeAgendaItem = demo.agendaItems.find((item) => item.id === message.payload.agendaItemId) ?? null;
    broadcast(workspaceId, meetingId, "overlay:agenda:changed", liveState.activeAgendaItem, "overlay");
    publishState(workspaceId, meetingId);
  }

  if (message.event === "control:nameplate:toggle") {
    if (liveState.activeNameplate?.memberId === message.payload.memberId) {
      const previous = liveState.activeNameplate;
      liveState.activeNameplate = null;
      broadcast(workspaceId, meetingId, "overlay:nameplate:hide", { memberId: previous.memberId }, "overlay");
    } else {
      const member = demo.members.find((item) => item.id === message.payload.memberId);
      liveState.activeNameplate = member
        ? {
            memberId: member.id,
            name: member.name,
            party: member.party,
            role: member.role,
            color: member.color
          }
        : null;
      broadcast(workspaceId, meetingId, "overlay:nameplate:show", liveState.activeNameplate, "overlay");
    }
    publishState(workspaceId, meetingId);
  }

  if (message.event === "control:clear-all") {
    liveState.activeAgendaItem = null;
    liveState.activeNameplate = null;
    liveState.voteResult = null;
    broadcast(workspaceId, meetingId, "overlay:clear-all", {}, "overlay");
    publishState(workspaceId, meetingId);
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === "/api/bootstrap") {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ...demo, liveState: getLiveState() }));
    return;
  }

  if (url.pathname === "/") {
    res.writeHead(302, { location: "/control.html" });
    res.end();
    return;
  }

  const requestedPath = normalize(url.pathname.replace(/^\/+/, ""));
  const filePath = join(publicDir, requestedPath);
  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    await readFile(filePath);
    res.writeHead(200, { "content-type": mimeType(filePath) });
    createReadStream(filePath).pipe(res);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
});

server.on("upgrade", (req, socket) => {
  if (req.headers.upgrade?.toLowerCase() !== "websocket") {
    socket.destroy();
    return;
  }

  const accept = createHash("sha1")
    .update(`${req.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
    .digest("base64");

  socket.write(
    [
      "HTTP/1.1 101 Switching Protocols",
      "Upgrade: websocket",
      "Connection: Upgrade",
      `Sec-WebSocket-Accept: ${accept}`,
      "",
      ""
    ].join("\r\n")
  );

  sockets.add(socket);
  socket.on("data", (buffer) => {
    for (const text of decodeFrames(buffer)) {
      try {
        handleClientEvent(socket, JSON.parse(text));
      } catch (error) {
        send(socket, "error", { message: error.message });
      }
    }
  });
  socket.on("close", () => sockets.delete(socket));
  socket.on("error", () => sockets.delete(socket));
});

function encodeFrame(text) {
  const payload = Buffer.from(text);
  const header = payload.length < 126 ? Buffer.from([0x81, payload.length]) : Buffer.from([0x81, 126, payload.length >> 8, payload.length & 255]);
  return Buffer.concat([header, payload]);
}

function decodeFrames(buffer) {
  const messages = [];
  let offset = 0;
  while (offset + 2 <= buffer.length) {
    const byte2 = buffer[offset + 1];
    let length = byte2 & 0x7f;
    let cursor = offset + 2;
    if (length === 126) {
      length = buffer.readUInt16BE(cursor);
      cursor += 2;
    } else if (length === 127) {
      length = Number(buffer.readBigUInt64BE(cursor));
      cursor += 8;
    }
    const masked = (byte2 & 0x80) === 0x80;
    const mask = masked ? buffer.subarray(cursor, cursor + 4) : null;
    cursor += masked ? 4 : 0;
    const payload = buffer.subarray(cursor, cursor + length);
    if (payload.length < length) break;
    const decoded = Buffer.alloc(payload.length);
    for (let index = 0; index < payload.length; index += 1) {
      decoded[index] = masked ? payload[index] ^ mask[index % 4] : payload[index];
    }
    messages.push(decoded.toString("utf8"));
    offset = cursor + length;
  }
  return messages;
}

function mimeType(filePath) {
  return {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8"
  }[extname(filePath)] ?? "application/octet-stream";
}

server.listen(3000, () => {
  console.log("Fullmäktige Live prototype");
  console.log("Control panel: http://localhost:3000/control.html");
  console.log("Overlay:       http://localhost:3000/overlay.html");
});
