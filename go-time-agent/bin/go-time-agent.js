#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { train, generate } from "../src/model.js";

async function main(args) {
  const [command, ...values] = args;
  if (command === "train" && values.length === 2) {
    const text = await readFile(values[0], "utf8");
    const model = train(text);
    await writeFile(values[1], JSON.stringify(model), { flag: "wx" });
    console.log(`Model saved to ${values[1]}`);
  } else if (command === "generate" && (values.length === 2 || values.length === 3)) {
    const model = JSON.parse(await readFile(values[0], "utf8"));
    const length = values[2] === undefined ? 200 : Number(values[2]);
    console.log(generate(model, values[1], length));
  } else {
    throw new Error("Usage: go-time-agent train <corpus.txt> <new-model.json>\n       go-time-agent generate <model.json> <seed> [length]");
  }
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
