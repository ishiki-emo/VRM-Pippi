const fs = require("fs");
const data = require("esbuild").buildSync({
  entryPoints: ["main.js"],
  bundle: true,
  minify: true,
  write: false,
}).outputFiles[0].contents;
fs.writeFileSync("Peek/app.gz", require("zlib").gzipSync(data));
