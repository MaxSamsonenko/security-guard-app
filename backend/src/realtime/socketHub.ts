import type { IncomingMessage, Server as HttpServer } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";

import { getStoredUserById } from "../db/store.js";
import { verifyAuthToken } from "../lib/auth.js";

type CollectionName = "events" | "users";
type ConnectionUser = {
  id: string;
  role: "ADMIN" | "GUARD";
  username: string;
};

type AuthenticatedSocket = WebSocket & {
  user?: ConnectionUser;
  isAlive?: boolean;
};

type UpgradeSocket = Duplex & {
  write(chunk: string): boolean;
  destroy(): void;
};

const clients = new Set<AuthenticatedSocket>();
let webSocketServer: WebSocketServer | null = null;
let heartbeatInterval: ReturnType<typeof setInterval> | null = null;

const sendJson = (socket: AuthenticatedSocket, payload: Record<string, unknown>) => {
  if (socket.readyState !== socket.OPEN) {
    return;
  }

  socket.send(JSON.stringify(payload));
};

const rejectUpgrade = (socket: UpgradeSocket, statusCode: number, message: string) => {
  socket.write(
    `HTTP/1.1 ${statusCode} ${message}\r\n` +
      "Connection: close\r\n" +
      "Content-Type: text/plain\r\n" +
      `Content-Length: ${Buffer.byteLength(message)}\r\n` +
      "\r\n" +
      message
  );
  socket.destroy();
};

const getConnectionUser = (request: IncomingMessage): ConnectionUser | null => {
  const requestUrl = request.url ?? "/";
  const parsedUrl = new URL(requestUrl, "http://localhost");
  const token = parsedUrl.searchParams.get("token")?.trim();

  if (!token) {
    return null;
  }

  try {
    const payload = verifyAuthToken(token);
    const user = getStoredUserById(payload.sub);

    if (!user || !user.isActive) {
      return null;
    }

    return {
      id: user.id,
      role: user.role,
      username: user.username,
    };
  } catch {
    return null;
  }
};

const startHeartbeat = () => {
  if (heartbeatInterval) {
    return;
  }

  heartbeatInterval = setInterval(() => {
    for (const socket of clients) {
      if (!socket.isAlive) {
        clients.delete(socket);
        socket.terminate();
        continue;
      }

      socket.isAlive = false;
      socket.ping();
    }
  }, 30000);
};

const stopHeartbeatIfIdle = () => {
  if (!clients.size && heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }
};

export const attachRealtimeServer = (server: HttpServer) => {
  if (webSocketServer) {
    return webSocketServer;
  }

  webSocketServer = new WebSocketServer({ noServer: true });

  webSocketServer.on("connection", (socket: AuthenticatedSocket) => {
    clients.add(socket);
    socket.isAlive = true;

    socket.on("pong", () => {
      socket.isAlive = true;
    });

    socket.on("close", () => {
      clients.delete(socket);
      stopHeartbeatIfIdle();
    });

    sendJson(socket, {
      type: "connected",
      userId: socket.user?.id ?? null,
      role: socket.user?.role ?? null,
      at: new Date().toISOString(),
    });

    startHeartbeat();
  });

  server.on("upgrade", (request, socket, head) => {
    const parsedUrl = new URL(request.url ?? "/", "http://localhost");

    if (parsedUrl.pathname !== "/ws") {
      rejectUpgrade(socket as UpgradeSocket, 404, "Not found");
      return;
    }

    const connectionUser = getConnectionUser(request);

    if (!connectionUser) {
      rejectUpgrade(socket as UpgradeSocket, 401, "Unauthorized");
      return;
    }

    webSocketServer?.handleUpgrade(request, socket, head, (ws) => {
      const authenticatedSocket = ws as AuthenticatedSocket;
      authenticatedSocket.user = connectionUser;
      webSocketServer?.emit("connection", authenticatedSocket, request);
    });
  });

  return webSocketServer;
};

export const broadcastCollectionsInvalidated = (input: {
  collections: CollectionName[];
  reason: string;
  entityId?: string | null;
  eventId?: string | null;
  guestId?: string | null;
  userId?: string | null;
}) => {
  const collections = [...new Set(input.collections)];

  if (!collections.length) {
    return;
  }

  const payload = {
    type: "collections.invalidated",
    collections,
    reason: input.reason,
    entityId: input.entityId ?? null,
    eventId: input.eventId ?? null,
    guestId: input.guestId ?? null,
    userId: input.userId ?? null,
    at: new Date().toISOString(),
  };

  for (const socket of clients) {
    sendJson(socket, payload);
  }
};
