import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Determine if we should use the Vite proxy (same-origin) or direct backend URL
 * In development, use same-origin to leverage Vite proxy for proper cookie handling
 * In production, use the configured backend URL
 */
export function getBaseURL() {
  const isDev = import.meta.env.DEV;

  if (isDev) return "";
  if (typeof window === "undefined") return "";

  return import.meta.env.VITE_API_URL ?? window.location.origin;
}

export function formatJSONError(error: string) {
  try {
    const parsed = JSON.parse(error);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed[0].message;
    }
    return error;
  } catch {
    return error;
  }
}
