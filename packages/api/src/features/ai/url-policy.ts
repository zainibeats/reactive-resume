import type { AIProvider } from "@reactive-resume/ai/types";
import { AI_PROVIDER_DEFAULT_BASE_URLS } from "@reactive-resume/ai/types";
import { env } from "@reactive-resume/env/server";
import { fetchPublic, isPrivateOrLoopbackHost, parseUrl } from "@reactive-resume/utils/url-security.node";

type ResolveAiBaseUrlInput = {
	provider: AIProvider;
	baseURL?: string | null;
};

const LOCAL_AI_PROVIDERS = new Set<AIProvider>(["ollama", "lmstudio"]);

function assertSafeUrl(input: string, errorCode: string, options?: { allowUnsafe?: boolean }) {
	const parsed = parseUrl(input);
	if (!parsed) throw new Error(errorCode);
	if (parsed.username || parsed.password) throw new Error(errorCode);
	if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error(errorCode);

	if (!options?.allowUnsafe) {
		if (parsed.protocol !== "https:") throw new Error(errorCode);
		if (isPrivateOrLoopbackHost(parsed.hostname)) throw new Error(errorCode);
	}

	parsed.hash = "";
	return parsed.toString();
}

export function resolveAiBaseUrl(input: ResolveAiBaseUrlInput) {
	const baseURL = input.baseURL?.trim() || AI_PROVIDER_DEFAULT_BASE_URLS[input.provider];
	if (!baseURL) throw new Error("INVALID_AI_BASE_URL");

	return assertSafeUrl(baseURL, "INVALID_AI_BASE_URL", {
		allowUnsafe: env.FLAG_ALLOW_UNSAFE_AI_BASE_URL || LOCAL_AI_PROVIDERS.has(input.provider),
	});
}

/** Local or plain-HTTP endpoints are operator-managed, so their models keep their own generation limits. */
export function isLocalAiBaseUrl(input: ResolveAiBaseUrlInput) {
	const baseURL = input.baseURL?.trim() || AI_PROVIDER_DEFAULT_BASE_URLS[input.provider];
	const parsed = baseURL ? parseUrl(baseURL) : null;

	return parsed !== null && (parsed.protocol === "http:" || isPrivateOrLoopbackHost(parsed.hostname));
}

/**
 * Where a user chooses the endpoint, requests may only reach public addresses, checked when each connection opens, and
 * never follow redirects. Server AI (`AI_PROVIDER`), the unsafe flag and local providers (Ollama, LM Studio) are
 * operator choices, so they use plain fetch.
 */
export function aiTransport(provider?: AIProvider): { fetch?: typeof fetch } {
	if (env.AI_PROVIDER || env.FLAG_ALLOW_UNSAFE_AI_BASE_URL) return {};
	if (provider && LOCAL_AI_PROVIDERS.has(provider)) return {};
	return { fetch: fetchPublic };
}
