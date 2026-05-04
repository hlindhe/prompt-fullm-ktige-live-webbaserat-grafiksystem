# WebSocket structure

The prototype uses the same message contract that the Socket.io version should keep, but it currently runs on native WebSocket so it can start without package installation.

## Client handshake

```json
{
  "event": "client:hello",
  "payload": {
    "clientType": "control",
    "workspaceId": "workspace-demo",
    "meetingId": "meeting-demo"
  }
}
```

`clientType` is either `control` or `overlay`. The backend uses this to target state updates.

## Control events

```json
{ "event": "control:agenda:activate", "payload": { "workspaceId": "workspace-demo", "meetingId": "meeting-demo", "agendaItemId": "a1" } }
```

```json
{ "event": "control:nameplate:toggle", "payload": { "workspaceId": "workspace-demo", "meetingId": "meeting-demo", "memberId": "m1" } }
```

```json
{ "event": "control:clear-all", "payload": { "workspaceId": "workspace-demo", "meetingId": "meeting-demo" } }
```

## Overlay events

```json
{ "event": "overlay:state", "payload": "LiveState" }
```

```json
{ "event": "overlay:agenda:changed", "payload": { "id": "a1", "paragraphNumber": "§ 12", "title": "Upprop och val av justerare" } }
```

```json
{ "event": "overlay:nameplate:show", "payload": { "memberId": "m1", "name": "Anna Bergström", "party": "S", "role": "ordförande", "color": "#ef4444" } }
```

```json
{ "event": "overlay:nameplate:hide", "payload": { "memberId": "m1" } }
```

```json
{ "event": "overlay:clear-all", "payload": {} }
```
