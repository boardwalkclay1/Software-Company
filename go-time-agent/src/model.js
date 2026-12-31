const ORDER = 3;

export function train(text) {
  if (typeof text !== "string" || !text.length) throw new Error("Training text must not be empty.");
  const chars = Array.from(text);
  const transitions = Object.create(null);
  for (let i = 0; i < chars.length; i++) {
    for (let size = 0; size <= Math.min(ORDER, i); size++) {
      const context = chars.slice(i - size, i).join("");
      const next = transitions[context] ??= Object.create(null);
      next[chars[i]] = (next[chars[i]] ?? 0) + 1;
    }
  }
  return { version: 1, order: ORDER, transitions };
}

export function generate(model, seed, length = 200, random = Math.random) {
  if (!model || model.version !== 1 || model.order !== ORDER ||
      !model.transitions || typeof model.transitions !== "object" || !model.transitions[""]) {
    throw new Error("Invalid or unsupported model.");
  }
  if (!Number.isInteger(length) || length < 1 || length > 10000) {
    throw new Error("Length must be an integer between 1 and 10000.");
  }
  const result = Array.from(seed);
  for (let i = 0; i < length; i++) {
    let choices;
    for (let size = Math.min(ORDER, result.length); size >= 0; size--) {
      const context = size ? result.slice(-size).join("") : "";
      if (Object.hasOwn(model.transitions, context)) {
        choices = model.transitions[context];
        break;
      }
    }
    const entries = Object.entries(choices);
    if (!entries.length || entries.some(([char, count]) => Array.from(char).length !== 1 || !Number.isSafeInteger(count) || count < 1)) {
      throw new Error("Invalid model transition.");
    }
    const total = entries.reduce((sum, [, count]) => sum + count, 0);
    let pick = random() * total;
    for (const [char, count] of entries) {
      pick -= count;
      if (pick < 0) {
        result.push(char);
        break;
      }
    }
  }
  return result.join("");
}
