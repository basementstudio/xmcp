const { brotliCompressSync } = require("node:zlib");

// Express loads these JSON tables synchronously. Keep each one in its original
// module so it is decoded once, only when that module is first required.
module.exports = function compressLookupTable(source) {
  const json = JSON.stringify(JSON.parse(source));
  const data = brotliCompressSync(json).toString("base64");
  return `
    const { brotliDecompressSync } = require("node:zlib");
    module.exports = JSON.parse(brotliDecompressSync(Buffer.from("${data}", "base64")).toString("utf8"));
  `;
};
