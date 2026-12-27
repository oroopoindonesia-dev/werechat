import { createRoot } from "react-dom/client";
import { usePartySocket } from "partysocket/react";
import React, { useState, useEffect } from "react";
import {
	BrowserRouter,
	Routes,
	Route,
	Navigate,
	useParams,
} from "react-router";
import { nanoid } from "nanoid";

import type { ChatMessage, Message } from "../shared";

interface UserSession {
	id: string;
	email: string;
	username: string;
}

function AuthGate({ onAuthSuccess }: { onAuthSuccess: (user: UserSession) => void }) {
	const [isLogin, setIsLogin] = useState(false);
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [username, setUsername] = useState("");
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(false);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setError("");
		setLoading(true);

		try {
			const endpoint = isLogin ? "/api/login" : "/api/register";
			const payload = isLogin
				? { email, password }
				: { email, password, username };

			const res = await fetch(endpoint, {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(payload),
			});

			const data = (await res.json()) as {
				success?: boolean;
				user?: UserSession;
				error?: string;
			};

			if (!res.ok || !data.success || !data.user) {
				setError(data.error || "Authentication failed.");
				setLoading(false);
				return;
			}

			localStorage.setItem("werechat_user", JSON.stringify(data.user));
			onAuthSuccess(data.user);
		} catch {
			setError("Network error. Please check your connection.");
		} finally {
			setLoading(false);
		}
	};

	return (
		<div style={{ maxWidth: "400px", margin: "20px auto", padding: "10px" }}>
			<h5 style={{ fontWeight: 700, marginBottom: "6px", color: "#111b21" }}>
				{isLogin ? "Welcome Back to WereChat" : "Create Your WereChat Account"}
			</h5>
			<p style={{ fontSize: "13.5px", color: "#54656f", marginBottom: "18px" }}>
				{isLogin
					? "Sign in with your email and password to join the room."
					: "Register once with your email, password, and display name to start chatting."}
			</p>

			{error && (
				<div
					style={{
						background: "#fee2e2",
						color: "#b91c1c",
						padding: "10px 14px",
						borderRadius: "10px",
						fontSize: "13px",
						marginBottom: "14px",
					}}
				>
					{error}
				</div>
			)}

			<form onSubmit={handleSubmit}>
				{!isLogin && (
					<div style={{ marginBottom: "12px" }}>
						<label style={{ fontSize: "12px", fontWeight: 600, color: "#111b21" }}>
							Display Name (Shown in Chat)
						</label>
						<input
							type="text"
							required
							placeholder="e.g. Alex Rivera"
							value={username}
							onChange={(e) => setUsername(e.target.value)}
							style={{ width: "100%", marginBottom: 0 }}
						/>
					</div>
				)}

				<div style={{ marginBottom: "12px" }}>
					<label style={{ fontSize: "12px", fontWeight: 600, color: "#111b21" }}>
						Email Address
					</label>
					<input
						type="email"
						required
						placeholder="you@example.com"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						style={{ width: "100%", marginBottom: 0 }}
					/>
				</div>

				<div style={{ marginBottom: "16px" }}>
					<label style={{ fontSize: "12px", fontWeight: 600, color: "#111b21" }}>
						Password (Min. 6 characters)
					</label>
					<input
						type="password"
						required
						minLength={6}
						placeholder="••••••••"
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						style={{ width: "100%", marginBottom: 0 }}
					/>
				</div>

				<button
					type="submit"
					disabled={loading}
					className="button-primary"
					style={{ width: "100%" }}
				>
					{loading
						? "Please wait..."
						: isLogin
							? "Sign In & Enter Chat"
							: "Register & Start Chatting"}
				</button>
			</form>

			<div style={{ textAlign: "center", marginTop: "14px", fontSize: "13px" }}>
				{isLogin ? (
					<span>
						Don&apos;t have an account?{" "}
						<a
							href="#register"
							onClick={(e) => {
								e.preventDefault();
								setIsLogin(false);
								setError("");
							}}
							style={{ color: "#0088cc", fontWeight: 600 }}
						>
							Register here
						</a>
					</span>
				) : (
					<span>
						Already have an account?{" "}
						<a
							href="#login"
							onClick={(e) => {
								e.preventDefault();
								setIsLogin(true);
								setError("");
							}}
							style={{ color: "#0088cc", fontWeight: 600 }}
						>
							Log in here
						</a>
					</span>
				)}
			</div>
		</div>
	);
}

function App() {
	const [user, setUser] = useState<UserSession | null>(null);
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const { room } = useParams();

	useEffect(() => {
		const saved = localStorage.getItem("werechat_user");
		if (saved) {
			try {
				setUser(JSON.parse(saved));
			} catch {
				localStorage.removeItem("werechat_user");
			}
		}
	}, []);

	const socket = usePartySocket({
		party: "chat",
		room,
		onMessage: (evt) => {
			const message = JSON.parse(evt.data as string) as Message;
			if (message.type === "add") {
				const foundIndex = messages.findIndex((m) => m.id === message.id);
				if (foundIndex === -1) {
					setMessages((prev) => [...prev, message]);
				} else {
					setMessages((prev) => {
						const copy = [...prev];
						copy[foundIndex] = message;
						return copy;
					});
				}
			} else if (message.type === "update") {
				setMessages((prev) =>
					prev.map((m) => (m.id === message.id ? message : m)),
				);
			} else if (message.type === "all") {
				setMessages(message.messages);
			}
		},
	});

	if (!user) {
		return <AuthGate onAuthSuccess={(u) => setUser(u)} />;
	}

	const handleLogout = () => {
		localStorage.removeItem("werechat_user");
		setUser(null);
	};

	return (
		<div className="chat container" style={{ width: "100%", padding: 0 }}>
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "center",
					paddingBottom: "12px",
					marginBottom: "14px",
					borderBottom: "1px solid rgba(0, 136, 204, 0.15)",
				}}
			>
				<div style={{ fontSize: "13.5px", color: "#54656f" }}>
					Chatting as:{" "}
					<strong style={{ color: "#0088cc", fontSize: "14.5px" }}>
						{user.username}
					</strong>
				</div>
				<button
					type="button"
					onClick={handleLogout}
					style={{
						background: "#f1f5f9",
						color: "#475569",
						border: "none",
						borderRadius: "14px",
						padding: "0 12px",
						height: "28px",
						lineHeight: "28px",
						fontSize: "12px",
						boxShadow: "none",
					}}
				>
					Log Out
				</button>
			</div>

			<div style={{ flex: 1, overflowY: "auto", marginBottom: "14px" }}>
				{messages.length === 0 ? (
					<p
						style={{
							textAlign: "center",
							color: "#64748b",
							fontSize: "13.5px",
							marginTop: "30px",
						}}
					>
						No messages yet. Say hello as <b>{user.username}</b>!
					</p>
				) : (
					messages.map((message) => {
						const isMe = message.user === user.username;
						return (
							<div
								key={message.id}
								className="row message"
								style={{
									display: "flex",
									flexDirection: "column",
									alignItems: isMe ? "flex-end" : "flex-start",
									marginBottom: "10px",
								}}
							>
								<span
									style={{
										fontSize: "11.5px",
										fontWeight: 700,
										color: isMe ? "#0088cc" : "#00a884",
										marginBottom: "3px",
										padding: "0 6px",
									}}
								>
									{message.user}
								</span>
								<div
									style={{
										background: isMe ? "#0088cc" : "#e3f4fc",
										color: isMe ? "#ffffff" : "#111b21",
										padding: "9px 14px",
										borderRadius: isMe
											? "16px 16px 4px 16px"
											: "16px 16px 16px 4px",
										maxWidth: "80%",
										fontSize: "14.5px",
										lineHeight: "1.45",
										wordBreak: "break-word",
									}}
								>
									{message.content}
								</div>
							</div>
						);
					})
				)}
			</div>

			<form
				className="row"
				style={{ display: "flex", gap: "8px", marginBottom: 0 }}
				onSubmit={(e) => {
					e.preventDefault();
					const content = e.currentTarget.elements.namedItem(
						"content",
					) as HTMLInputElement;
					if (!content.value.trim()) return;

					const chatMessage: ChatMessage = {
						id: nanoid(8),
						content: content.value,
						user: user.username,
						role: "user",
					};
					setMessages((prev) => [...prev, chatMessage]);
					socket.send(
						JSON.stringify({
							type: "add",
							...chatMessage,
						} satisfies Message),
					);
					content.value = "";
				}}
			>
				<input
					type="text"
					name="content"
					placeholder={`Message as ${user.username}...`}
					autoComplete="off"
					style={{ flex: 1, marginBottom: 0 }}
				/>
				<button type="submit" className="button-primary">
					Send
				</button>
			</form>
		</div>
	);
}

createRoot(document.getElementById("root")!).render(
	<BrowserRouter>
		<Routes>
			<Route path="/" element={<Navigate to={`/${nanoid()}`} />} />
			<Route path="/:room" element={<App />} />
			<Route path="*" element={<Navigate to="/" />} />
		</Routes>
	</BrowserRouter>,
);
