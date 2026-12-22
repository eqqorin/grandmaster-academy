// Package only pinned, local, single-threaded assets. No network on a scan.
import {readFile,writeFile,mkdir,copyFile} from "node:fs/promises";
import {writeStockfish} from "./sf19-build.mjs";
await writeStockfish();
const root=new URL("../../",import.meta.url);
const original=await readFile(new URL("fair-engine126.mjs",root),"utf8");
const keep=original.indexOf("export async function analyze126");
if(keep<0)throw Error("Update the server adapter before changing the review engine.");
await writeFile(new URL("engine.mjs",import.meta.url),
  original.slice(0,keep)+'export {engineId,sample,exchange,initialize133,compare};\n');
await mkdir(new URL("assets/",import.meta.url),{recursive:true});
await copyFile(new URL("assets/chess.mjs",root),new URL("assets/chess.mjs",import.meta.url));
