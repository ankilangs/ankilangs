import { t } from "../lib/i18n";
import { toast } from "../ui/toast";

const SPEED = { min: 0.6, max: 1.8, step: 0.1 };

/** For the keys + and −. Says the new speed, because nothing else shows it. */
export function nextSpeed(old: number, direction: 1 | -1): number {
  const wanted = +(old + direction * SPEED.step).toFixed(1);
  const speed = Math.min(SPEED.max, Math.max(SPEED.min, wanted));
  toast(t("Speed: {n} ×", { n: speed.toFixed(1) }));
  return speed;
}

export function Slider({
  label,
  text,
  onChange,
  ...input
}: {
  label: string;
  /** The value, for people */
  text: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label>
      {label}: {text}
      <input
        type="range"
        {...input}
        onChange={(e) => onChange(+e.target.value)}
      />
    </label>
  );
}

export const SpeedSlider = ({
  speed,
  onChange,
}: {
  speed: number;
  onChange: (change: { speed: number }) => void;
}) => (
  <Slider
    label={t("Speed")}
    text={`${speed.toFixed(1)} ×`}
    {...SPEED}
    value={speed}
    onChange={(speed) => onChange({ speed })}
  />
);

export const SoundSliders = ({
  pause,
  speed,
  onChange,
}: {
  pause: number;
  speed: number;
  onChange: (change: { pause?: number; speed?: number }) => void;
}) => (
  <>
    <Slider
      label={t("Pause after a word")}
      text={`${pause} s`}
      min={0}
      max={3}
      step={0.25}
      value={pause}
      onChange={(pause) => onChange({ pause })}
    />
    <SpeedSlider speed={speed} onChange={onChange} />
  </>
);
