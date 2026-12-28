export function getFrontendAuthCallbackURL(path: string): string {
  const fallbackURL = new URL("/", window.location.origin);
  const callbackURL = new URL(path, window.location.origin);

  return callbackURL.origin === window.location.origin
    ? callbackURL.toString()
    : fallbackURL.toString();
}
