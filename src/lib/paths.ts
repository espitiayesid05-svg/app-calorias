/** Resolve a file that ships with the app, relative to the current page. Works at / and at /app-calorias/. */
export function appUrl(path: string): string {
  const clean = path.replace(/^\.\//, "");
  return new URL(clean, document.baseURI).href;
}

/** Directory of the current page, always with a trailing slash. */
export function appBase(): string {
  return new URL("./", document.baseURI).href;
}
