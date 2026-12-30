// npm start brings node_modules into step with package-lock.json before it starts Electron (scripts/start.js).
// The comparison runs on made-up lockfiles; the running-program test runs on a copy of node.exe. No Electron.
// Run: node test/start-install-check.cjs
//
// Guarded: an installed Electron older than the lock is caught, as is a package the lock adds; optional
// packages for other platforms are not; no install record at all counts as out of step; and a program that is
// running cannot be replaced, so npm install waits until it has ended.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { staleDependencies, binaryFree } = require(path.join(__dirname, '..', 'scripts', 'start.js'));

let fail = 0;
const ok = (name, cond) => {
  if (!cond) fail++;
  console.log(`  ${cond ? 'PASS' : 'FAIL'} ${name}`);
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tagfox-install-check-'));
const project = (locked, installed) => {
  const dir = fs.mkdtempSync(path.join(tmp, 'p-'));
  fs.writeFileSync(path.join(dir, 'package-lock.json'), JSON.stringify({ lockfileVersion: 3, packages: locked }));
  if (installed) {
    fs.mkdirSync(path.join(dir, 'node_modules'));
    fs.writeFileSync(path.join(dir, 'node_modules', '.package-lock.json'), JSON.stringify({ lockfileVersion: 3, packages: installed }));
  }
  return dir;
};
const root = { '': { name: 'tagbrowser', version: '1.5.1' } };
const lock = {
  ...root,
  'node_modules/electron': { version: '45.8.3', dev: true },
  'node_modules/koffi': { version: '3.3.4' },
  'node_modules/@esbuild/linux-x64': { version: '0.25.0', optional: true, os: ['linux'] },
  'node_modules/app-builder-lib/node_modules/tar': { version: '7.5.24', dev: true },
};
const inStep = {
  'node_modules/electron': { version: '45.8.3' },
  'node_modules/koffi': { version: '3.3.4' },
  'node_modules/app-builder-lib/node_modules/tar': { version: '7.5.24' },
};

async function main() {
  try {
    ok('in step: nothing to install, though a package for another platform is not installed', staleDependencies(project(lock, inStep)).length === 0);

    const old = staleDependencies(project(lock, { ...inStep, 'node_modules/electron': { version: '43.8.7' } }));
    ok(
      `an older Electron than the lock is caught (${JSON.stringify(old)})`,
      old.length === 1 && old[0].name === 'electron' && old[0].installed === '43.8.7' && old[0].locked === '45.8.3'
    );

    const added = staleDependencies(project({ ...lock, 'node_modules/mammoth': { version: '1.13.1', dev: true } }, inStep));
    ok(`a package the lock adds is caught (${JSON.stringify(added)})`, added.length === 1 && added[0].name === 'mammoth' && added[0].installed === null);

    const nested = staleDependencies(project(lock, { ...inStep, 'node_modules/app-builder-lib/node_modules/tar': { version: '7.5.22' } }));
    ok(`a nested package is compared too (${JSON.stringify(nested)})`, nested.length === 1 && nested[0].name === 'tar');

    const none = staleDependencies(project(lock, null));
    ok('with nothing installed, node_modules is out of step', none.length === 1 && none[0].name === 'node_modules');

    // A running program is locked against writing; once it has ended it is free. The copy keeps the test off
    // node's own folder, which an unelevated process cannot write to whether node is running or not.
    const exe = path.join(tmp, 'running-copy.exe');
    fs.copyFileSync(process.execPath, exe);
    ok('a program that is not running is free', binaryFree(exe, 0));
    const child = spawn(exe, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });
    await new Promise((r) => child.once('spawn', r));
    ok('a running program is not free', !binaryFree(exe, 0));
    const ended = new Promise((r) => child.once('exit', r));
    child.kill();
    await ended;
    ok('it is free once it has ended (waiting up to 5s)', binaryFree(exe, 5000));
    ok('a missing program counts as free', binaryFree(path.join(tmp, 'no-such.exe'), 0));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(fail ? `\n${fail} FAILED` : '\nALL PASS');
  process.exitCode = fail ? 1 : 0;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
