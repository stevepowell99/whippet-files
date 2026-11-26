// The main half of sending a row to another app's Open, Save or Select Folder dialog (file-dialog-handoff.js),
// against real Windows file dialogs. It relaunches itself on a hidden desktop (hidden-desktop.cjs), so the
// dialogs never reach the screen or take the focus and it needs nobody's leave; --here runs it on this desktop
// instead, to watch. It takes about forty seconds, which is why it is not in npm test.
//
// Each dialog is shown by a pwsh 7 this script starts (WinForms' OpenFileDialog, SaveFileDialog and
// FolderBrowserDialog, which are the standard #32770 dialog), so its PID is known and no keystroke is sent to
// any app. pwsh 7 because Windows PowerShell's .NET shows the old folder tree rather than Select Folder. Each
// dialog is given 2.5 seconds after it appears: at 0.8 the first dialog on the fresh desktop sometimes ignored
// the press and later cleared its file-name box (November 2026), as if it were still being built. It checks:
//   - an Open dialog is recognised as one, with its folder and an empty file name;
//   - a folder sent to it is navigated to (the dialog's address bar names it afterwards), and the dialog stays;
//   - a file sent to it opens: the dialog closes and hands that path back to PowerShell (the positive control);
//   - the closed dialog is then refused, with a reason;
//   - a Save dialog is recognised as one, with its file name;
//   - a folder sent to it fills in folder + name, and Save is NOT pressed: the dialog is still open seconds
//     later and PowerShell has handed nothing back;
//   - a child control is not taken for a dialog;
//   - an Open dialog whose button reads Insert (fixtures/relabelled-open-dialog.ps1, Windows' IFileOpenDialog
//     with SetOkButtonLabel) is still an Open dialog, and a file sent to it is chosen;
//   - a Select Folder dialog is recognised as one, with its folder;
//   - a file sent to it shows the file's own folder, and nothing is chosen: the dialog is still open and
//     PowerShell has handed nothing back;
//   - one press of its button afterwards chooses that folder (the positive control).
// Every PowerShell it started is killed by PID at the end.
//
// Run: node test/manual-file-dialog.cjs   (or with --here to watch the dialogs on screen)

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const APP_DIR = path.join(__dirname, '..');
const args = process.argv.slice(2);
const logAt = args.indexOf('--log');
if (!args.includes('--here')) {
  const log = path.join(APP_DIR, '_tmp', `manual-file-dialog-${process.pid}.log`);
  fs.mkdirSync(path.dirname(log), { recursive: true });
  fs.writeFileSync(log, '');
  const code = require('./hidden-desktop.cjs').runOnHiddenDesktop(`"${process.execPath}" "${__filename}" --here --log "${log}"`);
  process.stdout.write(fs.readFileSync(log, 'utf8'));
  fs.rmSync(log, { force: true });
  process.exit(code);
}
if (logAt >= 0) {
  // On the hidden desktop there is no console to read, so everything goes to the file the launcher prints.
  const file = args[logAt + 1];
  const write = (...a) => fs.appendFileSync(file, a.map((x) => (typeof x === 'string' ? x : require('util').inspect(x))).join(' ') + '\n');
  console.log = write;
  console.error = write;
}

const koffi = require('koffi');
const handoff = require('../file-dialog-handoff.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (p) => String(p || '').replace(/[\\/]+$/, '').toLowerCase();

handoff.available(); // loads the module's bindings first, which declare the HWND type used below
const user32 = koffi.load('user32.dll');
const EnumProc = koffi.proto('bool __stdcall ManualTestEnumProc(HWND hwnd, intptr_t lParam)');
const EnumWindows = user32.func('bool __stdcall EnumWindows(ManualTestEnumProc *cb, intptr_t lParam)');
const EnumChildWindows = user32.func('bool __stdcall EnumChildWindows(HWND hWndParent, ManualTestEnumProc *cb, intptr_t lParam)');
const GetWindowThreadProcessId = user32.func('uint32_t __stdcall GetWindowThreadProcessId(HWND hWnd, _Out_ uint32_t *pid)');
const GetClassNameW = user32.func('int __stdcall GetClassNameW(HWND hWnd, _Out_ uint16_t *lpClassName, int nMaxCount)');
const IsWindow = user32.func('bool __stdcall IsWindow(HWND hWnd)');
const IsWindowVisible = user32.func('bool __stdcall IsWindowVisible(HWND hWnd)');
const GetDlgItem = user32.func('HWND __stdcall GetDlgItem(HWND hDlg, int nIDDlgItem)');
const PostCommand = user32.func('PostMessageW', 'bool', ['HWND', 'uint32_t', 'uintptr_t', 'HWND']);
const SendTextOut = user32.func('SendMessageTimeoutW', 'intptr_t', ['HWND', 'uint32_t', 'uintptr_t', koffi.out(koffi.pointer('uint16_t')), 'uint32_t', 'uint32_t', koffi.out(koffi.pointer('uintptr_t'))]);
const buf = Buffer.alloc(512);
const cls = (h) => buf.toString('utf16le', 0, GetClassNameW(h, buf, 256) * 2);

function windowsOf(pid, wantClass, parent) {
  const out = [];
  const cb = koffi.register((h) => {
    const p = [0];
    GetWindowThreadProcessId(h, p);
    if (p[0] === pid && cls(h) === wantClass && IsWindowVisible(h)) out.push(h);
    return true;
  }, koffi.pointer(EnumProc));
  if (parent) EnumChildWindows(parent, cb, 0);
  else EnumWindows(cb, 0);
  koffi.unregister(cb);
  return out;
}

/** A control's text in another process. */
function controlText(h) {
  const out = Buffer.alloc(1024);
  const res = [0];
  if (!SendTextOut(h, 0x000d, 500, out, 2, 1000, res)) return null;
  return out.toString('utf16le', 0, Number(res[0]) * 2);
}

function startDialog(kind, folder) {
  if (kind === 'Relabelled') {
    const script = path.join(__dirname, 'fixtures', 'relabelled-open-dialog.ps1');
    return watch(spawn('pwsh.exe', ['-NoProfile', '-STA', '-File', script, '-Folder', folder, '-Label', 'Insert'], { stdio: ['ignore', 'pipe', 'pipe'] }));
  }
  const ps =
    kind === 'Folder'
      ? `Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; ` +
        `$d.InitialDirectory = '${folder}'; if ($d.ShowDialog() -eq 'OK') { [Console]::Out.Write('PICKED:' + $d.SelectedPath) }`
      : `Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.${kind}FileDialog; ` +
        `$d.InitialDirectory = '${folder}'; ${kind === 'Save' ? "$d.FileName = 'report.txt'; " : ''}` +
        `if ($d.ShowDialog() -eq 'OK') { [Console]::Out.Write('PICKED:' + $d.FileName) }`;
  return watch(spawn('pwsh.exe', ['-NoProfile', '-STA', '-Command', ps], { stdio: ['ignore', 'pipe', 'pipe'] }));
}
function watch(child) {
  child.out = '';
  child.err = '';
  child.exited = false;
  child.stdout.on('data', (d) => (child.out += d));
  child.stderr.on('data', (d) => (child.err += d));
  child.on('exit', () => (child.exited = true));
  return child;
}

/** The child's dialog, waited for up to 24 seconds (the relabelled one compiles its C# first). */
async function dialogOf(child) {
  for (let i = 0; i < 160 && !child.exited; i++) {
    const found = windowsOf(child.pid, '#32770');
    if (found.length) {
      await sleep(2500); // let the dialog finish building its controls
      return found[0];
    }
    await sleep(150);
  }
  return null;
}

async function main() {
  const failures = [];
  const check = (ok, label) => {
    console.log(`  ${ok ? 'PASS' : 'FAIL'} ${label}`);
    if (!ok) failures.push(label);
  };
  const root = path.join(APP_DIR, '_tmp', 'manual-file-dialog-' + process.pid);
  const a = path.join(root, 'start here');
  const b = path.join(root, 'send here');
  fs.mkdirSync(a, { recursive: true });
  fs.mkdirSync(b, { recursive: true });
  const fileInB = path.join(b, 'pick me.txt');
  fs.writeFileSync(fileInB, 'x\n');
  const started = [];
  try {
    check(handoff.available(), `koffi loads (${handoff.loadError() || 'ok'})`);

    // Open dialog.
    const open = startDialog('Open', a);
    started.push(open);
    console.log(`Open dialog: pwsh PID ${open.pid}`);
    const openDlg = await dialogOf(open);
    check(!!openDlg, 'the Open dialog appears');
    if (openDlg) {
      const t = handoff.describeFileDialog(openDlg);
      check(!!t && t.info.kind === 'open', `recognised as an Open dialog (${JSON.stringify(t && t.info)})`);
      check(!!t && norm(t.info.folder) === norm(a) && t.info.fileName === '', 'with its folder and an empty file name');
      const firstChild = windowsOf(open.pid, 'Edit', openDlg)[0];
      check(!!firstChild && handoff.describeFileDialog(firstChild) === null, 'a control inside it is not taken for a dialog');

      let r = handoff.sendToFileDialog(t, b, true);
      check(r.ok && r.did === 'navigated', `a folder is sent (${JSON.stringify(r)})`);
      await sleep(1200);
      const after = handoff.describeFileDialog(openDlg);
      check(!!after && norm(after.info.folder) === norm(b), `the dialog now shows that folder (${after && after.info.folder})`);

      r = handoff.sendToFileDialog(t, fileInB, false);
      check(r.ok && r.did === 'opened', `a file is sent (${JSON.stringify(r)})`);
      for (let i = 0; i < 40 && !open.exited; i++) await sleep(150);
      check(norm(open.out.replace(/^PICKED:/, '')) === norm(fileInB), `the dialog opened that file ("${open.out}")`);
      const stale = handoff.sendToFileDialog(t, b, true);
      check(!stale.ok && /closed/.test(stale.error), `the closed dialog is refused ("${stale.error}")`);
    }

    // Save dialog.
    const save = startDialog('Save', a);
    started.push(save);
    console.log(`Save dialog: pwsh PID ${save.pid}`);
    const saveDlg = await dialogOf(save);
    check(!!saveDlg, 'the Save dialog appears');
    if (saveDlg) {
      const t = handoff.describeFileDialog(saveDlg);
      check(!!t && t.info.kind === 'save', `recognised as a Save dialog (${JSON.stringify(t && t.info)})`);
      const name = t ? t.info.fileName : '';
      check(/^report(\.txt)?$/.test(name), `with its file name ("${name}")`);
      const r = handoff.sendToFileDialog(t, b, true);
      check(r.ok && r.did === 'filled' && norm(r.text) === norm(path.join(b, name)), `a folder fills in folder + name (${JSON.stringify(r)})`);
      await sleep(2500);
      check(IsWindow(saveDlg) && !save.exited && save.out === '', 'Save was not pressed: the dialog is still open and nothing was handed back');
      const again = handoff.describeFileDialog(saveDlg);
      check(!!again && norm(again.info.fileName) === norm(path.join(b, name)), `the file-name box holds it ("${again && again.info.fileName}")`);
    }

    // An Open dialog whose button the app has relabelled.
    const relabelled = startDialog('Relabelled', a);
    started.push(relabelled);
    console.log(`Relabelled Open dialog: pwsh PID ${relabelled.pid}`);
    const relDlg = await dialogOf(relabelled);
    check(!!relDlg, `the relabelled Open dialog appears${relDlg ? '' : ` (stderr: ${relabelled.err.trim().slice(0, 300)})`}`);
    if (relDlg) {
      const label = String(controlText(GetDlgItem(relDlg, 1)) || '');
      check(label.replace(/&/g, '') === 'Insert', `its button reads Insert ("${label}")`);
      const t = handoff.describeFileDialog(relDlg);
      check(!!t && t.info.kind === 'open', `still recognised as an Open dialog (${JSON.stringify(t && t.info)})`);
      const r = handoff.sendToFileDialog(t, fileInB, false);
      check(r.ok && r.did === 'opened', `a file is sent (${JSON.stringify(r)})`);
      for (let i = 0; i < 40 && !relabelled.exited; i++) await sleep(150);
      check(norm(relabelled.out.replace(/^PICKED:/, '')) === norm(fileInB), `its button was pressed: the dialog chose that file ("${relabelled.out}")`);
    }

    // Select Folder dialog.
    const pick = startDialog('Folder', a);
    started.push(pick);
    console.log(`Select Folder dialog: pwsh PID ${pick.pid}`);
    const pickDlg = await dialogOf(pick);
    check(!!pickDlg, 'the Select Folder dialog appears');
    if (pickDlg) {
      const t = handoff.describeFileDialog(pickDlg);
      check(!!t && t.info.kind === 'folder', `recognised as a Select Folder dialog (${JSON.stringify(t && t.info)})`);
      check(!!t && norm(t.info.folder) === norm(a), 'with its folder');
      const r = handoff.sendToFileDialog(t, fileInB, false);
      check(r.ok && r.did === 'navigated' && norm(r.text) === norm(b), `a file sent to it sends the file's own folder (${JSON.stringify(r)})`);
      await sleep(1500);
      const after = handoff.describeFileDialog(pickDlg);
      check(!!after && norm(after.info.folder) === norm(b), `the dialog now shows that folder (${after && after.info.folder})`);
      check(IsWindow(pickDlg) && !pick.exited && pick.out === '', 'and nothing was chosen: the dialog is still open and nothing was handed back');
      PostCommand(pickDlg, 0x0111, 1, GetDlgItem(pickDlg, 1));
      for (let i = 0; i < 40 && !pick.exited; i++) await sleep(150);
      check(norm(pick.out.replace(/^PICKED:/, '')) === norm(b), `one press of its button then chooses that folder ("${pick.out}")`);
    }
  } catch (e) {
    failures.push('threw: ' + (e && e.stack ? e.stack : e));
    console.error(e);
  } finally {
    for (const c of started) {
      if (!c.exited) {
        try {
          process.kill(c.pid);
        } catch (_) {}
      }
      console.log(`closed pwsh PID ${c.pid}`);
    }
    try {
      fs.rmSync(root, { recursive: true, force: true });
    } catch (_) {}
  }
  if (failures.length) {
    console.log(`\nmanual-file-dialog: ${failures.length} failure(s)`);
    for (const f of failures) console.log('  - ' + f);
    process.exit(1);
  }
  console.log('\nmanual-file-dialog: all checks passed');
}

main();
