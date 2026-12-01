/** Inserts `<base href>` so a GitHub Pages 404 shell still loads scripts from the app prefix. */
export function injectWebBaseHref(html: string, basePath: string): string {
  const href = `${basePath.replace(/\/$/, '')}/`;
  if (/<base\s/i.test(html)) {
    return html;
  }
  if (!/<head[^>]*>/i.test(html)) {
    return html;
  }
  return html.replace(/<head([^>]*)>/i, `<head$1><base href="${href}">`);
}

/** Root-absolute URLs in the export that ignore `experiments.baseUrl`. */
export function urlsOutsideBase(html: string, basePath: string): string[] {
  const prefix = `${basePath.replace(/\/$/, '')}/`;
  const urls = [...html.matchAll(/(?:src|href)=["'](\/[^"']*)["']/gi)].map(
    (match) => match[1] ?? '',
  );
  return urls.filter((url) => url !== prefix.slice(0, -1) && !url.startsWith(prefix));
}
