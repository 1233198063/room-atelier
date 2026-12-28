/**
 * The claude.ai Artifact runtime, for when the app is published as an
 * Artifact. There `window.claude.use(name)` resolves a capability, or null
 * when this view can't run it; on localhost there is no `window.claude`.
 *
 * Only the calls the app makes are typed here; the platform's own type
 * definitions are the reference for the rest.
 */

export interface SampleError {
  code: string;
  message: string;
  text?: string;
}

interface SampleOptions {
  images?: Blob[];
  modelTier?: "default" | "complex" | "quick";
  signal?: AbortSignal;
  cache?: boolean;
}

interface Capabilities {
  sample: { json<T = unknown>(input: string, options?: SampleOptions): Promise<T> };
  downloads: { save(request: { filename: string; data: string | Blob }): Promise<{ status: "saved" | "delivered" }> };
}

declare global {
  interface Window {
    claude?: { use(name: string): Promise<unknown> };
  }
}

/** True when the app runs inside a claude.ai Artifact. */
export const onArtifact = () => typeof window !== "undefined" && typeof window.claude?.use === "function";

/** The capability's namespace, or null when there is none (not an Artifact, not granted, not served). */
export function capability<K extends keyof Capabilities>(name: K): Promise<Capabilities[K] | null> {
  if (!onArtifact()) return Promise.resolve(null);
  return (window.claude!.use(name) as Promise<Capabilities[K] | null>).catch(() => null);
}

export const isSampleError = (e: unknown): e is SampleError =>
  typeof e === "object" && e !== null && typeof (e as SampleError).code === "string";
