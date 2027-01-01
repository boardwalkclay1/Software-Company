/**
 * GO TIME - TWO-WORD COMMANDS
 *
 * Built-in "verb noun" commands live in the two-word.json command modules.
 * Users can register their own pair as an alias of a built-in one, so a
 * registration can only ever run an action that already fits its verb.
 */

export const TWO_WORD_VERBS = ["delete", "save", "open", "take", "record"];

const storageKey = scope => `go-two-word-${scope}`;

function normalize(text) {
  return String(text || "").normalize("NFKC").toLocaleLowerCase()
    .replace(/[\p{P}\p{S}]/gu, " ").replace(/\s+/g, " ").trim();
}

export function getRegisteredWords(scope) {
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(storageKey(scope)) || "[]");
    return Array.isArray(saved)
      ? saved.filter(item => typeof item?.phrase === "string" && typeof item.target === "string")
      : [];
  } catch {
    return [];
  }
}

function save(scope, items) {
  globalThis.localStorage.setItem(storageKey(scope), JSON.stringify(items));
}

/**
 * builtIns are the two-word phrases an alias may point to; reserved are all
 * phrases already in use.
 */
export function registerWords(scope, { verb, word, target }, builtIns, reserved = builtIns) {
  const noun = normalize(word);

  if (!TWO_WORD_VERBS.includes(verb)) throw new Error("Choose delete, save, open, take or record.");
  if (!/^[\p{L}\p{M}\p{N}]+$/u.test(noun)) throw new Error("The second word must be a single word.");
  if (!builtIns.includes(target) || !target.startsWith(`${verb} `)) {
    throw new Error(`Choose an action that belongs to “${verb}”.`);
  }

  const phrase = `${verb} ${noun}`;
  if (reserved.some(item => normalize(item) === phrase)) {
    throw new Error(`“${phrase}” is already a command.`);
  }

  save(scope, [...getRegisteredWords(scope).filter(item => item.phrase !== phrase), { phrase, target }]);
  return phrase;
}

export function removeWords(scope, phrase) {
  save(scope, getRegisteredWords(scope).filter(item => item.phrase !== phrase));
}

/** Returns the built-in phrase behind a registered alias, otherwise the transcript. */
export function expandWords(scope, transcript) {
  const spoken = normalize(transcript);
  return getRegisteredWords(scope).find(item => item.phrase === spoken)?.target ?? transcript;
}
