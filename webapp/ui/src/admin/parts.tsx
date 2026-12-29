import { useLanguages } from "../lib/app";
import { toast } from "../ui/toast";

export async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied");
  } catch {
    toast("Select the text and copy it");
  }
}

export function LanguageChips({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (locales: string[]) => void;
}) {
  return (
    <div className="chips">
      {useLanguages().map((l) => (
        <label key={l.locale} className="chip">
          <input
            type="checkbox"
            checked={selected.includes(l.locale)}
            onChange={(e) =>
              onChange(
                e.target.checked
                  ? [...selected, l.locale]
                  : selected.filter((x) => x !== l.locale),
              )
            }
          />
          {l.name}
        </label>
      ))}
    </div>
  );
}
