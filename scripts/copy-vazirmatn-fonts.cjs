const fs = require("node:fs");
const path = require("node:path");

const source = path.join(
  process.cwd(),
  "node_modules",
  "vazirmatn",
  "fonts",
  "webfonts",
  "Vazirmatn[wght].woff2",
);
const destinationDirectory = path.join(process.cwd(), "public", "fonts", "webfonts");
const destination = path.join(destinationDirectory, "Vazirmatn[wght].woff2");

if (!fs.existsSync(source)) {
  throw new Error(
    "Vazirmatn variable font was not found. Make sure the vazirmatn package is installed.",
  );
}

fs.mkdirSync(destinationDirectory, { recursive: true });
fs.copyFileSync(source, destination);
console.log("Copied local Vazirmatn variable font to public/fonts/webfonts.");
