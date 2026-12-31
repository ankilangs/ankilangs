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

/** Not the IPA of minimal pairs and sounds: there it is what people learn. */
const IPA_FIELDS = ["Target IPA", "IPA"];
export const hasIpa = (model: { fields: string[] }): boolean =>
  model.fields.some((f) => IPA_FIELDS.includes(f));
export const withoutIpa = (
  fields: Record<string, string>,
): Record<string, string> => ({
  ...fields,
  ...Object.fromEntries(IPA_FIELDS.map((f) => [f, ""])),
});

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

/** How many versions `showOne` can show. 1: the card is always the same. */
export function countVersions(html: string): number {
  const { content } = Object.assign(document.createElement("template"), {
    innerHTML: html,
  });
  const boxes = [...content.querySelectorAll(".changing")];
  return Math.max(1, ...boxes.map((box) => box.children.length));
}

/** The same as `src/note_models/rotate.js` in Anki. Scripts do not run in the preview. */
export function showOne(root: ParentNode, shown: number): void {
  for (const box of root.querySelectorAll<HTMLElement>(".changing")) {
    const texts = [...box.children] as HTMLElement[];
    const chosen = (shown + Number(box.dataset.shift ?? 0)) % texts.length;
    const others = box.classList.contains("others");
    texts.forEach((text, i) => {
      text.style.display = (i === chosen) !== others ? "block" : "none";
    });
  }
}
