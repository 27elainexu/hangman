// Refresh the offline dictionary after editing words.txt.
import { readFileSync, writeFileSync } from "node:fs";

const source = new URL("words.txt", import.meta.url);
const output = new URL("../web/static/assignment/words.js", import.meta.url);
const words = readFileSync(source, "utf8").replace(/\r?\n$/, "").split(/\r?\n/);
if (words.some(word => !/^[a-z]+$/.test(word))) {
  throw new Error("Expected one lowercase ASCII word per line.");
}
writeFileSync(output, 'const dictionaryWords = `' + [...new Set(words)].join("\n") + '`.split("\\n");\n');
