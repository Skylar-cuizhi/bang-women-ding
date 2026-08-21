const STORAGE_KEY = "bang-women-ding:v1";
const CHANGE_EVENT = "bang-women-ding:change";

function emptyDatabase() {
  return { rooms: {}, participants: [], responses: [] };
}

function readDatabase() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return parsed?.rooms && parsed?.participants && parsed?.responses ? parsed : emptyDatabase();
  } catch {
    return emptyDatabase();
  }
}

function writeDatabase(database) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(database));
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

function makeId(prefix) {
  const random = globalThis.crypto?.randomUUID?.().replaceAll("-", "").slice(0, 10)
    || Math.random().toString(36).slice(2, 12);
  return `${prefix}_${random}`;
}

export function createRoom(clientId) {
  const database = readDatabase();
  const roomId = makeId("room");
  const participantId = makeId("user");
  const now = new Date().toISOString();

  database.rooms[roomId] = {
    id: roomId,
    topic: "今晚吃什么",
    status: "collecting",
    creatorId: participantId,
    createdAt: now,
    result: null,
    completedAt: null,
  };
  database.participants.push({
    roomId,
    participantId,
    clientId,
    displayName: "我",
    submitted: false,
    joinedAt: now,
  });
  writeDatabase(database);
  return { roomId, participantId };
}

export function getRoom(roomId) {
  const database = readDatabase();
  const room = database.rooms[roomId];
  if (!room) return null;

  const participants = database.participants
    .filter((participant) => participant.roomId === roomId)
    .sort((left, right) => left.joinedAt.localeCompare(right.joinedAt));
  const responses = database.responses.filter((response) => response.roomId === roomId);

  return { ...room, participants, responses };
}

export function joinRoom(roomId, clientId) {
  const database = readDatabase();
  if (!database.rooms[roomId]) return null;

  const existing = database.participants.find(
    (participant) => participant.roomId === roomId && participant.clientId === clientId,
  );
  if (existing) return existing;

  const participantCount = database.participants.filter((participant) => participant.roomId === roomId).length;
  const participant = {
    roomId,
    participantId: makeId("user"),
    clientId,
    displayName: `朋友 ${participantCount + 1}`,
    submitted: false,
    joinedAt: new Date().toISOString(),
  };
  database.participants.push(participant);
  writeDatabase(database);
  return participant;
}

export function submitResponse(roomId, participantId, content, isPrivate) {
  const database = readDatabase();
  const room = database.rooms[roomId];
  const participant = database.participants.find(
    (item) => item.roomId === roomId && item.participantId === participantId,
  );
  if (!room || room.status !== "collecting" || !participant || !content.trim()) return false;

  const existingIndex = database.responses.findIndex(
    (response) => response.roomId === roomId && response.participantId === participantId,
  );
  const response = {
    roomId,
    participantId,
    content: content.trim().slice(0, 120),
    private: Boolean(isPrivate),
    submittedAt: new Date().toISOString(),
  };

  if (existingIndex >= 0) database.responses[existingIndex] = response;
  else database.responses.push(response);
  participant.submitted = true;
  writeDatabase(database);
  return true;
}

export function saveDecision(roomId, result) {
  const database = readDatabase();
  const room = database.rooms[roomId];
  if (!room || room.status === "completed") return false;
  room.result = result;
  room.status = "decided";
  writeDatabase(database);
  return true;
}

export function completeDecision(roomId) {
  const database = readDatabase();
  const room = database.rooms[roomId];
  if (!room || !room.result) return false;
  room.status = "completed";
  room.completedAt = new Date().toISOString();
  writeDatabase(database);
  return true;
}

export function subscribeToRooms(callback) {
  const onChange = () => callback();
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}
