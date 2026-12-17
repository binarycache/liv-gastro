/**
 * Build a standalone Android APK that embeds the JS bundle
 * (runs without Metro).
 */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = __dirname.replace(/[\\/]scripts$/, "");
const release = process.argv.includes("--release");
const variant = release ? "assembleRelease" : "assembleDebug";
const outApk = path.join(
  root,
  "android",
  "app",
  "build",
  "outputs",
  "apk",
  release ? "release" : "debug",
  release ? "app-release.apk" : "app-debug.apk"
);
const distDir = path.join(root, "dist");
const distApk = path.join(
  distDir,
  release ? "LivGastro-release.apk" : "LivGastro-standalone.apk"
);

function run(cmd, args, cwd) {
  console.log(`> ${cmd} ${args.join(" ")}`);
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: "inherit",
    shell: true,
    env: { ...process.env, CI: "1" },
  });
  if (res.status !== 0) process.exit(res.status || 1);
}

const assetsDir = path.join(root, "android", "app", "src", "main", "assets");
fs.mkdirSync(assetsDir, { recursive: true });

run(
  "npx",
  [
    "expo",
    "export:embed",
    "--platform",
    "android",
    "--dev",
    "false",
    "--entry-file",
    "node_modules/expo-router/entry.js",
    "--bundle-output",
    "android/app/src/main/assets/index.android.bundle",
    "--assets-dest",
    "android/app/src/main/res",
  ],
  root
);

const gradlew = process.platform === "win32" ? "gradlew.bat" : "./gradlew";
run(gradlew, [variant], path.join(root, "android"));

fs.mkdirSync(distDir, { recursive: true });
fs.copyFileSync(outApk, distApk);
console.log(`\nStandalone APK ready:\n${distApk}\n`);
