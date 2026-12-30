/**
 * `npm start`: run Electron in this terminal and start it again when TagFox asks to restart.
 *
 * app.relaunch() starts the new process outside the terminal it came from, so Steve's npm start
 * window "terminated" every time TagFox restarted itself, and there was no longer a console to read.
 * A restart request is instead an exit with RESTART_EXIT_CODE, and this loop starts Electron again
 * in place. Any other exit code ends npm start as before.
 *
 * The wrapper's PID goes with the code, because environment variables outlive the wrapper: a TagFox
 * that app.relaunch() started, or anything it spawns, inherits them with no wrapper above it, and an
 * exit with RESTART_EXIT_CODE there ends TagFox for good. Main trusts the code only when its parent
 * is this PID.
 *
 * Before each start, including a restart, node_modules is checked against package-lock.json and brought
 * into step with npm install: a pull that changes Electron otherwise runs the new code on the old Electron.
 */
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const RESTART_EXIT_CODE = 75;
const root = path.join(__dirname, '..');

/** A dated line in the autostart log, which is all an autostarted TagFox has for a console. */
function logLine(text) {
  if (process.env.TAGFOX_TEST_HIDDEN) return; // the restart test's instances are not Steve's TagFox
  try {
    const dir = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'TagFox');
    fs.mkdirSync(dir, { recursive: true });
    const p = (n) => String(n).padStart(2, '0');
    const d = new Date();
    const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
    fs.appendFileSync(path.join(dir, 'autostart.log'), `${stamp} ${text}\n`);
  } catch (_) {}
}

/* Every Electron exit goes into the autostart log with its code and uptime: one that vanished (24 October
   2026) left nothing to say whether it quit (code 0: the last window closed, or File > Exit), was killed, or
   crashed. */
function logExit(child, startedAt, code, signal) {
  const mins = Math.round((Date.now() - startedAt) / 60000);
  logLine(`Whippet (pid ${child.pid}) exited with code ${code}${signal ? ', signal ' + signal : ''} after ${mins} min`);
}

/**
 * Packages whose installed version differs from package-lock.json, or which the lock names and npm has not
 * installed. npm records what it installed in node_modules/.package-lock.json. The lock also lists optional
 * packages for other platforms, which are never installed, so those do not count. With no record at all,
 * nothing is installed.
 */
function staleDependencies(dir = root) {
  const packagesIn = (file) => JSON.parse(fs.readFileSync(file, 'utf8')).packages || {};
  const locked = packagesIn(path.join(dir, 'package-lock.json'));
  let installed;
  try {
    installed = packagesIn(path.join(dir, 'node_modules', '.package-lock.json'));
  } catch (_) {
    return [{ name: 'node_modules', installed: null, locked: 'package-lock.json' }];
  }
  const stale = [];
  for (const [key, want] of Object.entries(locked)) {
    if (!key || !want.version) continue;
    const have = installed[key];
    if (!have && (want.optional || want.devOptional)) continue;
    if (!have || have.version !== want.version) {
      stale.push({ name: key.replace(/^.*node_modules\//, ''), installed: have ? have.version : null, locked: want.version });
    }
  }
  return stale;
}

/** True once nothing runs from `exe`. Windows refuses to open a running program for writing, and npm cannot
    replace it then; on a restart, Electron's helper processes can outlive its main process by a moment. */
function binaryFree(exe, ms) {
  const until = Date.now() + ms;
  for (;;) {
    try {
      fs.closeSync(fs.openSync(exe, 'r+'));
      return true;
    } catch (e) {
      if (e.code === 'ENOENT') return true;
      if (Date.now() >= until) return false;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
    }
  }
}

function updateIfStale() {
  const report = (text) => {
    console.log('[TagFox] ' + text);
    logLine(text);
  };
  let stale;
  try {
    stale = staleDependencies();
  } catch (e) {
    report(`install check not run: ${e.message}`);
    return;
  }
  if (!stale.length) return;
  const named = stale.slice(0, 5).map((s) => `${s.name} ${s.installed || 'missing'} -> ${s.locked}`).join(', ');
  report(`node_modules is out of step with package-lock.json (${named}${stale.length > 5 ? ` and ${stale.length - 5} more` : ''}): running npm install`);
  if (!binaryFree(path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'), 15000)) {
    report('npm install not run: Electron is still running from node_modules; starting with what is installed');
    return;
  }
  const npmCli = process.env.npm_execpath; // set under npm start, which the autostart task uses
  const r = npmCli
    ? spawnSync(process.execPath, [npmCli, 'install'], { cwd: root, stdio: 'inherit' })
    : spawnSync('npm', ['install'], { cwd: root, stdio: 'inherit', shell: true });
  const left = staleDependencies().length;
  if (r.status === 0 && !left) report('npm install done');
  else report(`npm install failed (exit ${r.status}${left ? `, ${left} package(s) still out of step` : ''}); starting with what is installed`);
}

function run() {
  updateIfStale();
  const electronBin = require('electron');
  const startedAt = Date.now();
  const child = spawn(electronBin, ['.', ...process.argv.slice(2)], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, TAGFOX_START_WRAPPER: String(RESTART_EXIT_CODE), TAGFOX_START_WRAPPER_PID: String(process.pid) },
  });
  child.on('exit', (code, signal) => {
    logExit(child, startedAt, code, signal);
    if (code === RESTART_EXIT_CODE) {
      console.log('[TagFox] restarting…');
      run();
    } else {
      process.exit(code == null ? (signal ? 1 : 0) : code);
    }
  });
}

if (require.main === module) run();

module.exports = { staleDependencies, binaryFree, updateIfStale };
