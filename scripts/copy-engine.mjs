import { copyFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const source = resolve("node_modules/stockfish/bin");
const destination = resolve("public/engine");
await mkdir(destination, { recursive: true });
await Promise.all([
  copyFile(resolve(source, "stockfish-19-lite-single.js"), resolve(destination, "stockfish.js")),
  copyFile(resolve(source, "stockfish-19-lite-single.wasm"), resolve(destination, "stockfish.wasm")),
  copyFile(resolve("node_modules/stockfish/Copying.txt"), resolve(destination, "COPYING.txt")),
]);
console.log("Stockfish 19 lite single-threaded browser engine copied to public/engine.");
