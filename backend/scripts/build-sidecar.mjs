import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const backendDir = resolve(__dirname, '..');
const repoRoot = resolve(backendDir, '..');
const distDir = join(backendDir, 'dist');
const wasmOutDir = join(distDir, 'wasm');
const bundlePath = join(distDir, 'sidecar-bundle.cjs');
const seaConfigPath = join(distDir, 'sea-config.json');
const seaBlobPath = join(distDir, 'sea-prep.blob');
const binariesDir = join(repoRoot, 'src-tauri', 'binaries');

function detectTargetTriple() {
  if (process.env.WAPP_TARGET_TRIPLE?.trim()) return process.env.WAPP_TARGET_TRIPLE.trim();
  if (process.platform === 'win32') {
    return process.arch === 'arm64' ? 'aarch64-pc-windows-msvc' : 'x86_64-pc-windows-msvc';
  }
  if (process.platform === 'darwin') {
    return process.arch === 'arm64' ? 'aarch64-apple-darwin' : 'x86_64-apple-darwin';
  }
  return process.arch === 'arm64' ? 'aarch64-unknown-linux-gnu' : 'x86_64-unknown-linux-gnu';
}

const targetTriple = detectTargetTriple();
const isWindowsTarget = targetTriple.includes('windows');
const sidecarName = `wapp-backend-${targetTriple}${isWindowsTarget ? '.exe' : ''}`;
const sidecarOutputPath = join(binariesDir, sidecarName);
const bundleOnly = process.argv.includes('--bundle-only');

const baileysWasmDir = join(backendDir, 'node_modules', 'baileys-core', 'dist', 'wasm');
const simdWasmSrc = join(baileysWasmDir, 'simd.wasm');
const nosimdWasmSrc = join(baileysWasmDir, 'nosimd.wasm');
if (!existsSync(simdWasmSrc) || !existsSync(nosimdWasmSrc)) {
  throw new Error(`baileys-core WASM assets not found in ${baileysWasmDir}. Run "npm ci" in backend/ first.`);
}

mkdirSync(wasmOutDir, { recursive: true });
copyFileSync(simdWasmSrc, join(wasmOutDir, 'simd.wasm'));
copyFileSync(nosimdWasmSrc, join(wasmOutDir, 'nosimd.wasm'));

const baileysCoreWasmPlugin = {
  name: 'baileys-core-sea-wasm',
  setup(build) {
    build.onLoad({ filter: /baileys-core[\\/]dist[\\/]index\.(js|cjs)$/ }, async (args) => {
      let source = readFileSync(args.path, 'utf8');
      const simdPattern = /simd:\s*(?:new URL\(["']\.\/wasm\/simd\.wasm["'],\s*import\.meta\.url\)|\(0,\s*import_node_path\.resolve\)\(__dirname,\s*["']wasm\/simd\.wasm["']\))/;
      const nosimdPattern = /nosimd:\s*(?:new URL\(["']\.\/wasm\/nosimd\.wasm["'],\s*import\.meta\.url\)|\(0,\s*import_node_path\.resolve\)\(__dirname,\s*["']wasm\/nosimd\.wasm["']\))/;
      const readWasmPattern = /return readFileSync\(location\);/;

      if (!simdPattern.test(source) || !nosimdPattern.test(source) || !readWasmPattern.test(source)) {
        throw new Error(`Unexpected baileys-core WASM loader structure in ${args.path}. Update scripts/build-sidecar.mjs.`);
      }

      source = source
        .replace(simdPattern, 'simd: "__BAILEYS_WASM_SIMD__"')
        .replace(nosimdPattern, 'nosimd: "__BAILEYS_WASM_NOSIMD__"')
        .replace(
          readWasmPattern,
          `if (location === "__BAILEYS_WASM_SIMD__" || location === "__BAILEYS_WASM_NOSIMD__") {
    const assetName = location === "__BAILEYS_WASM_SIMD__" ? "simd.wasm" : "nosimd.wasm";
    let seaMod;
    try { seaMod = require("node:sea"); } catch {}
    if (seaMod && typeof seaMod.isSea === "function" && seaMod.isSea()) {
      return Buffer.from(seaMod.getRawAsset(assetName));
    }
    return readFileSync(require("node:path").join(__dirname, "wasm", assetName));
  }
  return readFileSync(location);`,
        );

      return { contents: source, loader: 'js' };
    });
  },
};

console.info('[sidecar] Bundling backend/src/index.ts with esbuild...');
await esbuild.build({
  entryPoints: [join(backendDir, 'src', 'index.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  outfile: bundlePath,
  sourcemap: false,
  logLevel: 'info',
  plugins: [baileysCoreWasmPlugin],
  define: {
    'import.meta.url': '__wappImportMetaUrl',
  },
  banner: {
    js: 'const __wappImportMetaUrl = require("node:url").pathToFileURL(typeof __filename === "string" ? __filename : process.execPath).href;',
  },
});

if (bundleOnly) {
  console.info(`[sidecar] Bundle created at ${bundlePath} (--bundle-only).`);
  process.exit(0);
}

mkdirSync(binariesDir, { recursive: true });
rmSync(sidecarOutputPath, { force: true });

const nodeMajor = Number(process.versions.node.split('.')[0]);
const seaConfig = {
  main: bundlePath,
  output: nodeMajor >= 26 ? sidecarOutputPath : seaBlobPath,
  disableExperimentalSEAWarning: true,
  useSnapshot: false,
  useCodeCache: false,
  assets: {
    'simd.wasm': simdWasmSrc,
    'nosimd.wasm': nosimdWasmSrc,
  },
};
writeFileSync(seaConfigPath, `${JSON.stringify(seaConfig, null, 2)}\n`, 'utf8');

if (nodeMajor >= 26) {
  console.info(`[sidecar] Building Node ${process.versions.node} SEA binary -> ${sidecarOutputPath}`);
  execFileSync(process.execPath, [`--build-sea=${seaConfigPath}`], { stdio: 'inherit', cwd: backendDir });
  if (process.platform === 'darwin') {
    execFileSync('codesign', ['--sign', '-', '--force', sidecarOutputPath], { stdio: 'inherit' });
  }
} else {
  console.info(`[sidecar] Generating SEA blob with Node ${process.versions.node}...`);
  execFileSync(process.execPath, ['--experimental-sea-config', seaConfigPath], { stdio: 'inherit', cwd: backendDir });

  copyFileSync(process.execPath, sidecarOutputPath);
  if (process.platform !== 'win32') chmodSync(sidecarOutputPath, 0o755);

  if (process.platform === 'darwin') {
    execFileSync('codesign', ['--remove-signature', sidecarOutputPath], { stdio: 'inherit' });
  } else if (process.platform === 'win32') {
    try {
      execFileSync('signtool', ['remove', '/s', sidecarOutputPath], { stdio: 'inherit' });
    } catch {
      // signtool is optional; postject injects cleanly into node.exe on Windows runners
    }
  }

  // Invoke postject's JavaScript CLI with the current Node executable.
  // This avoids relying on the Windows .cmd shim, which can fail when
  // launched through child_process.execFileSync on some Windows setups.
  const postjectCli = join(backendDir, 'node_modules', 'postject', 'dist', 'cli.js');
  if (!existsSync(postjectCli)) {
    throw new Error(
      `postject CLI not found at ${postjectCli}. Run "npm ci" inside backend/ first.`,
    );
  }

  const postjectArgs = [
    postjectCli,
    sidecarOutputPath,
    'NODE_SEA_BLOB',
    seaBlobPath,
    '--sentinel-fuse',
    'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2',
  ];
  if (process.platform === 'darwin') postjectArgs.push('--macho-segment-name', 'NODE_SEA');

  console.info(`[sidecar] Injecting SEA blob into ${sidecarOutputPath}...`);
  execFileSync(process.execPath, postjectArgs, {
    stdio: 'inherit',
    cwd: backendDir,
  });

  if (process.platform === 'darwin') {
    execFileSync('codesign', ['--sign', '-', sidecarOutputPath], { stdio: 'inherit' });
  }
}

console.info(`[sidecar] Ready: ${sidecarOutputPath}`);
