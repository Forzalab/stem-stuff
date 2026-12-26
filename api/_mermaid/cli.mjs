// cli.mjs — stdin Mermaid source -> one JSON line (parse.mjs) on stdout, for server/cluck_reply_checks/diagram.py.
import { parseDiagram } from "./parse.mjs";
let source = "";
process.stdin.setEncoding("utf8").on("data", (c) => { source += c; }).on("end", () => process.stdout.write(JSON.stringify(parseDiagram(source)) + "\n"));
