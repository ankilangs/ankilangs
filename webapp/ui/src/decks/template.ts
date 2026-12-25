/** The part of the template language of Anki that our cards use. */
export function render(
  template: string,
  fields: Record<string, string>,
): string {
  const filled = (name: string) => (fields[name] ?? "").trim() !== "";
  // Inner sections first, so that sections can be in sections.
  const section =
    /\{\{([#^])([^}]+)\}\}((?:(?!\{\{[#^])[\s\S])*?)\{\{\/\2\}\}/g;
  let text = template;
  for (;;) {
    const next = text.replace(
      section,
      (_all, kind: string, name: string, inner: string) =>
        (kind === "#") === filled(name) ? inner : "",
    );
    if (next === text) break;
    text = next;
  }
  return text.replace(/\{\{([^}]+)\}\}/g, (_all, name: string) =>
    sounds(fields[name] ?? ""),
  );
}

const sounds = (html: string): string =>
  html.replace(
    /\[sound:([^\]]+)\]/g,
    (_all, file: string) =>
      `<button type="button" class="sound" data-sound="${file}" aria-label="Play">▶</button>`,
  );

/** Pictures have only a file name, as in Anki. */
export const withMedia = (html: string): string =>
  html.replace(
    /<img src="([^"/:]+)"/g,
    (_all, file: string) => `<img alt="" src="/media/images/${file}"`,
  );
