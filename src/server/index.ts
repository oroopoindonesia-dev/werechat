import {
	type Connection,
	Server,
	type WSMessage,
	routePartykitRequest,
} from "partyserver";

import type { ChatMessage, Message } from "../shared";

interface EnvWithDB extends Env {
	DB: D1Database;
}

async function hashPassword(password: string): Promise<string> {
	const encoder = new TextEncoder();
	const data = encoder.encode(password + "_werechat_salt_2026");
	const hashBuffer = await crypto.subtle.digest("SHA-256", data);
	return Array.from(new Uint8Array(hashBuffer))
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
}

export class Chat extends Server<EnvWithDB> {
	static options = { hibernate: true };

	messages = [] as ChatMessage[];

	broadcastMessage(message: Message, exclude?: string[]) {
		this.broadcast(JSON.stringify(message), exclude);
	}

	onStart() {
		this.ctx.storage.sql.exec(
			`CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, user TEXT, role TEXT, content TEXT)`,
		);

		this.messages = this.ctx.storage.sql
			.exec(`SELECT * FROM messages`)
			.toArray() as ChatMessage[];
	}

	onConnect(connection: Connection) {
		connection.send(
			JSON.stringify({
				type: "all",
				messages: this.messages,
			} satisfies Message),
		);
	}

	saveMessage(message: ChatMessage) {
		const existingMessage = this.messages.find((m) => m.id === message.id);
		if (existingMessage) {
			this.messages = this.messages.map((m) => {
				if (m.id === message.id) {
					return message;
				}
				return m;
			});
		} else {
			this.messages.push(message);
		}

		this.ctx.storage.sql.exec(
			`INSERT INTO messages (id, user, role, content) VALUES (?, ?, ?, ?)
			 ON CONFLICT (id) DO UPDATE SET content = ?`,
			message.id,
			message.user,
			message.role,
			message.content,
			message.content,
		);
	}

	onMessage(connection: Connection, message: WSMessage) {
		this.broadcast(message);

		const parsed = JSON.parse(message as string) as Message;
		if (parsed.type === "add" || parsed.type === "update") {
			this.saveMessage(parsed);
		}
	}
}

export default {
	async fetch(request: Request, env: EnvWithDB) {
		const url = new URL(request.url);

		if (url.pathname === "/api/register" && request.method === "POST") {
			try {
				const body = (await request.json()) as {
					email?: string;
					password?: string;
					username?: string;
				};
				const email = (body.email || "").trim().toLowerCase();
				const password = body.password || "";
				const username = (body.username || "").trim();

				if (!email || !password || !username) {
					return Response.json(
						{ error: "Email, password, and display name are required." },
						{ status: 400 },
					);
				}

				if (password.length < 6) {
					return Response.json(
						{ error: "Password must be at least 6 characters." },
						{ status: 400 },
					);
				}

				const existing = await env.DB.prepare(
					"SELECT id FROM users WHERE email = ?",
				)
					.bind(email)
					.first();

				if (existing) {
					return Response.json(
						{ error: "Email is already registered. Please log in." },
						{ status: 409 },
					);
				}

				const id = crypto.randomUUID();
				const passwordHash = await hashPassword(password);
				const createdAt = Date.now();

				await env.DB.prepare(
					"INSERT INTO users (id, email, password_hash, username, created_at) VALUES (?, ?, ?, ?, ?)",
				)
					.bind(id, email, passwordHash, username, createdAt)
					.run();

				return Response.json({
					success: true,
					user: { id, email, username },
				});
			} catch {
				return Response.json(
					{ error: "Failed to register account. Please try again." },
					{ status: 500 },
				);
			}
		}

		if (url.pathname === "/api/login" && request.method === "POST") {
			try {
				const body = (await request.json()) as {
					email?: string;
					password?: string;
				};
				const email = (body.email || "").trim().toLowerCase();
				const password = body.password || "";

				if (!email || !password) {
					return Response.json(
						{ error: "Email and password are required." },
						{ status: 400 },
					);
				}

				const passwordHash = await hashPassword(password);
				const user = await env.DB.prepare(
					"SELECT id, email, username FROM users WHERE email = ? AND password_hash = ?",
				)
					.bind(email, passwordHash)
					.first<{ id: string; email: string; username: string }>();

				if (!user) {
					return Response.json(
						{ error: "Invalid email or password." },
						{ status: 401 },
					);
				}

				return Response.json({
					success: true,
					user,
				});
			} catch {
				return Response.json(
					{ error: "Failed to log in. Please try again." },
					{ status: 500 },
				);
			}
		}

		return (
			(await routePartykitRequest(request, { ...env })) ||
			env.ASSETS.fetch(request)
		);
	},
} satisfies ExportedHandler<EnvWithDB>;
