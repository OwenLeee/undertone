import type { ChatMessage } from "@/lib/chat-api";

export const SECRET = "unit-test-signing-secret-0123456789abcdef";

export const says = (content: string): ChatMessage => ({ role: "user", content });
