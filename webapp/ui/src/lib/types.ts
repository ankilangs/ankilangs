/** What the server sends. See `webapp/server/views.py`. */

export interface Language {
  locale: string;
  name: string;
  rtl: boolean;
  tag: string;
}

export interface Deck {
  id: string;
  /**
   * Not "concepts": a deck with its own notes, see `al_tools/sentences.py`.
   */
  kind: "concepts" | NoteKind;
  list: string;
  list_name: string;
  source: string;
  target: string;
  builds_on: string;
}

export interface Settings {
  /** The language of the app. Empty: the one of the browser. */
  language?: string;
  pause?: number;
  speed?: number;
  late?: number;
  /** Yes, until somebody switches it off */
  show_ipa?: boolean;
  table_locales?: string;
  shortcuts?: boolean;
  show_answers?: boolean;
  /** Play the audio of a card when somebody goes to it. No, until they switch it on */
  autoplay?: boolean;
  /** Admins: the number of the last change on the page "Changes" that they read */
  changes_read?: number;
}

export interface Account {
  id: string;
  name: string;
  credit_name: string;
  email: string | null;
  role: "reviewer" | "admin";
  locales: string[];
  known_locales: string[];
  can_read_ipa: boolean;
  license_accepted_at: string | null;
  rights_confirmed_at: string | null;
  settings: Settings;
  has_password: boolean;
}

export interface Session {
  account: Account | null;
  version: string;
  logins: { github: boolean; email: boolean };
  languages?: Language[];
  decks?: Deck[];
  lists?: { id: string; name: string; count: number }[];
}

export type Aspect = "word" | "audio" | "ipa";
export type IssueKind = "text" | "audio" | "concept" | "comment" | "unclear";

/** Why a word that somebody checked needs a new check */
export type Changed = "text" | "meaning" | "audio" | "ipa";

export interface MyIssue {
  id: string;
  kind: IssueKind;
  text: string;
  state: "open" | "replaced";
}

export interface BaseWord {
  id: string;
  text: string;
  ipa?: string;
  audio?: string;
  ipa_old?: boolean;
  audio_old?: boolean;
  checked?: Aspect[];
  /** How many people checked the text and the audio */
  people?: number;
}

export interface ReviewWord extends BaseWord {
  /** Missing: nobody checked it before */
  changed?: Changed[];
  /** I am one of the `people` */
  mine?: boolean;
  concepts: string[];
  issues?: MyIssue[];
  extra?: boolean;
}

export interface ReviewConcept {
  text: string;
  locale?: string;
  hint?: string;
  priority?: Priority;
}

export interface Review {
  locale: string;
  words: ReviewWord[];
  concepts: Record<string, ReviewConcept>;
  /** The words on the cards of each deck */
  decks: Record<string, string[]>;
}

export type Role = "main" | "extra" | "rare";
/** How soon a beginner needs the word. A tag in Anki. */
export type Priority = "" | "1" | "2" | "3";
export type Card = "Pronunciation" | "Spelling" | "Listening" | "Reading";

export interface TableWord extends BaseWord {
  role?: Role;
}

export interface TableConcept {
  id: string;
  label: string;
  clarification: string;
  priority: Priority;
  lists: string[];
  cells: Record<string, TableWord[]>;
  explanations: Record<string, string>;
  none: string[];
}

export interface OwnHint {
  concept: string;
  word: string;
  card: Card;
  addition: string;
  replacement: string;
}

export interface ConceptWord extends BaseWord {
  locale: string;
  role: Role;
  checked: Aspect[];
  checks: { name: string; at: string; aspects: Aspect[]; author: boolean }[];
  audio_source: string;
  tts_text: string;
  tts_is_ssml: boolean;
  also: { id: string; label: string }[];
}

export interface ConceptDeck extends Deck {
  excluded: string;
  keep_separate: boolean;
  notes: string;
  hints: OwnHint[];
}

export interface Issue {
  id: string;
  account_id: string;
  name: string;
  kind: IssueKind;
  concept_id: string;
  word_id: string;
  deck_id: string;
  text: string;
  state: "open" | "replaced";
  at: string;
  locale: string;
  word_text: string;
  label: string;
}

export interface ConceptDetails {
  id: string;
  label: string;
  clarification: string;
  priority: Priority;
  picture: string;
  picture_source: string;
  explanations: Record<string, string>;
  no_own_word: string[];
  lists: string[];
  words: ConceptWord[];
  decks: ConceptDeck[];
  issues: Issue[];
}

export interface TodoEntry {
  concept: string;
  word?: string;
  locale?: string;
  deck?: string;
  text?: string;
  issue?: string;
}

export interface Problem {
  level: "serious" | "info";
  kind: string;
  text: string;
}

export interface SameQuestion {
  concept: string;
  source: string;
  target: string;
  deck: string;
}

export interface DeckNote {
  /** For links, also from the cards in Anki */
  id: string;
  concept: string;
  concepts: string[];
  word: string;
  target_word: string;
  source_word: string;
  small: boolean;
  source_text: string;
  target_text: string;
  audio: string;
  cards: Card[];
  fields: string[];
  explanation: string;
  explanations: Record<string, string>;
  hints: Partial<Record<Card, string>>;
  own_hints: OwnHint[];
  notes: Record<string, string>;
  same: Partial<Record<Card, SameQuestion[]>>;
  content: string;
  checked: boolean;
  several: boolean;
  problems: Problem[];
}

export interface NoteModel {
  css: string;
  fields: string[];
  templates: Record<string, { front: string; back: string }>;
}

export type NoteKind = "word" | "gap" | "letter" | "sound" | "pair";

export interface NoteRecording {
  /** Empty for the main one, or the name of a field */
  slot: string;
  text: string;
  audio: string;
  old: boolean;
}

export interface SentenceNote {
  id: string;
  title: string;
  /** Of a letter: how to say it */
  subtitle?: string;
  /** What a person edits. Empty ones are left out. */
  values: Record<string, string>;
  /** The fields of the Anki note. Empty if a word does not fit. */
  fields: string[];
  sentences: number;
  cards: string[];
  recordings: NoteRecording[];
  content: string;
  checked: boolean;
  problems: Problem[];
  issues: Pick<Issue, "id" | "kind" | "text" | "name" | "at">[];
}

/** The answer for a deck without concepts */
export interface SentenceCards {
  deck: Deck & { kind: NoteKind };
  /** The words that a letter or a sound can use */
  examples: { label: string; text: string; ipa: string }[];
  model: NoteModel;
  names: string[];
  required: string[];
  notes: SentenceNote[];
}

export interface DeckCards {
  deck: Deck;
  model: NoteModel;
  notes: DeckNote[];
}

export interface DeckSummary extends Deck {
  notes: number;
  checked: number;
  serious: number;
  excluded: number;
  comments?: number;
}

export interface ChangeDetail {
  field: string;
  old: string | number;
  new: string | number;
  concept: string;
  label: string;
  word: string;
  locale: string;
  deck: string;
  card: string;
}

/** Something that a person checked, marked or commented */
export interface ChangeAbout {
  kind: "checked" | "issue" | "closed";
  aspects: ("word" | "audio" | "ipa" | "card")[];
  /** The kind of a mark or comment */
  issue: "" | "text" | "audio" | "concept" | "unclear" | "comment";
  text: string;
  /** For the address of the card */
  note: string;
  label: string;
  word: string;
  audio: string;
  locale: string;
  deck: string;
}

export interface Change {
  id: string;
  number: number;
  account_id: string;
  name: string;
  by_agent: boolean;
  at: string;
  title: string;
  undone_by: string;
  details: ChangeDetail[];
  about: ChangeAbout[];
}

/** What one person did without a long pause */
export interface ChangeGroup {
  /** Of the newest change */
  number: number;
  account_id: string;
  name: string;
  by_agent: boolean;
  from: string;
  to: string;
  /** How many older changes are not in `changes` */
  more: number;
  changes: (Change & { only_checks: boolean })[];
}
export interface ChangePage {
  groups: ChangeGroup[];
  next: number | null;
}

export interface AccountRow extends Account {
  last_visit: string | null;
  created_at: string;
  sessions: number;
  changes: number;
  checked: number;
}

/** One operation of a set of changes. See `webapp/server/ops.py`. */
export type Op = { op: string } & Record<string, unknown>;

export interface OpResult {
  word?: string;
  connected?: boolean;
  audio?: string;
  concept?: string;
  issue?: string;
  ipa?: string;
  note?: string;
}

export interface ChangeResult {
  id: string;
  results: OpResult[];
}

export interface WordChoice extends BaseWord {
  labels?: string[];
}

export interface ServerError {
  op: number | null;
  field: string;
  code: string;
  message: string;
  current?: unknown;
  choices?: WordChoice[];
}
