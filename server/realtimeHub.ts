import type { Server as HttpServer } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { verifyToken } from './auth.ts';
import { quizEngine } from './quizEngine.ts';

interface ClientMeta {
  ws: WebSocket;
  isAdmin: boolean;
  teamId?: string;
  isAlive: boolean;
}

export class RealtimeHub {
  private wss: WebSocketServer;
  private clients = new Set<ClientMeta>();
  private heartbeatInterval: NodeJS.Timeout;

  constructor(server: HttpServer) {
    this.wss = new WebSocketServer({ server, path: '/ws' });

    quizEngine.setBroadcaster(
      () => {
        void this.broadcastSnapshots();
      },
      () => this.getOnlineTeamIds(),
    );

    this.wss.on('connection', (ws) => {
      const client: ClientMeta = {
        ws,
        isAdmin: false,
        isAlive: true,
      };
      this.clients.add(client);

      ws.on('pong', () => {
        client.isAlive = true;
      });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as {
            type?: string;
            token?: string;
            adminToken?: string;
            participantToken?: string;
          };
          if (msg.type === 'auth') {
            const prevTeamId = client.teamId;

            if (msg.adminToken !== undefined || msg.participantToken !== undefined) {
              const adminPayload = verifyToken(msg.adminToken);
              const participantPayload = verifyToken(msg.participantToken);
              client.isAdmin = adminPayload?.role === 'admin';
              client.teamId =
                participantPayload?.role === 'participant' ? participantPayload.teamId : undefined;
            } else {
              const payload = verifyToken(msg.token);
              if (!payload) {
                client.isAdmin = false;
                client.teamId = undefined;
              } else if (payload.role === 'admin') {
                client.isAdmin = true;
                client.teamId = undefined;
              } else if (payload.role === 'participant') {
                client.isAdmin = false;
                client.teamId = payload.teamId;
              }
            }

            if (prevTeamId !== client.teamId) {
              void this.broadcastSnapshots();
            } else {
              void this.sendSnapshotToClient(client);
            }
          } else if (msg.type === 'sync') {
            void this.sendSnapshotToClient(client);
          }
        } catch {
          // Ignore malformed client messages
        }
      });

      ws.on('close', () => {
        const hadTeam = Boolean(client.teamId);
        this.clients.delete(client);
        if (hadTeam) {
          void this.broadcastSnapshots();
        }
      });

      void this.sendSnapshotToClient(client);
    });

    this.heartbeatInterval = setInterval(() => {
      for (const client of this.clients) {
        if (!client.isAlive) {
          client.ws.terminate();
          this.clients.delete(client);
          continue;
        }
        client.isAlive = false;
        client.ws.ping();
      }
    }, 25_000);
  }

  getOnlineTeamIds(): Set<string> {
    const ids = new Set<string>();
    for (const c of this.clients) {
      if (c.teamId && c.ws.readyState === WebSocket.OPEN) {
        ids.add(c.teamId);
      }
    }
    return ids;
  }

  private async sendSnapshotToClient(client: ClientMeta): Promise<void> {
    if (client.ws.readyState !== WebSocket.OPEN) return;
    try {
      if (client.isAdmin) {
        const adminData = await quizEngine.getAdminSnapshot();
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.send(JSON.stringify({ type: 'admin_snapshot', data: adminData }));
        }
      }
      const publicData = await quizEngine.getPublicSnapshot(client.teamId);
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(
          JSON.stringify({ type: 'snapshot', teamId: client.teamId ?? null, data: publicData }),
        );
      }
    } catch (err) {
      console.error('Failed to send WebSocket snapshot:', err);
    }
  }

  async broadcastSnapshots(): Promise<void> {
    const activeClients = Array.from(this.clients).filter(
      (c) => c.ws.readyState === WebSocket.OPEN,
    );
    await Promise.allSettled(activeClients.map((client) => this.sendSnapshotToClient(client)));
  }

  close(): void {
    clearInterval(this.heartbeatInterval);
    this.wss.close();
  }
}
