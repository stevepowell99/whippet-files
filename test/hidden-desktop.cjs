// Run a command line on a hidden desktop of its own (CreateDesktop, never switched to), so the windows it opens
// never reach the screen, the taskbar or the focus. Child processes it starts land on the same desktop.
// Used by manual-file-dialog.cjs, whose real Open, Save and Select Folder dialogs then need nobody's leave.

const { spawnSync } = require('child_process');
const koffi = require('koffi');

let fns = null;
function load() {
  if (fns) return fns;
  const user32 = koffi.load('user32.dll');
  const kernel32 = koffi.load('kernel32.dll');
  const STARTUPINFOW = koffi.struct('HiddenDesktopStartupInfo', {
    cb: 'uint32_t', lpReserved: 'void *', lpDesktop: 'str16', lpTitle: 'void *',
    dwX: 'uint32_t', dwY: 'uint32_t', dwXSize: 'uint32_t', dwYSize: 'uint32_t',
    dwXCountChars: 'uint32_t', dwYCountChars: 'uint32_t', dwFillAttribute: 'uint32_t',
    dwFlags: 'uint32_t', wShowWindow: 'uint16_t', cbReserved2: 'uint16_t', lpReserved2: 'void *',
    hStdInput: 'void *', hStdOutput: 'void *', hStdError: 'void *',
  });
  koffi.struct('HiddenDesktopProcessInfo', { hProcess: 'void *', hThread: 'void *', dwProcessId: 'uint32_t', dwThreadId: 'uint32_t' });
  fns = {
    STARTUPINFOW,
    CreateDesktopW: user32.func('void * __stdcall CreateDesktopW(str16 name, void *dev, void *devmode, uint32_t flags, uint32_t access, void *sa)'),
    CloseDesktop: user32.func('bool __stdcall CloseDesktop(void *h)'),
    CreateProcessW: kernel32.func('bool __stdcall CreateProcessW(void *app, str16 cmd, void *pa, void *ta, bool inherit, uint32_t flags, void *env, void *cwd, HiddenDesktopStartupInfo *si, _Out_ HiddenDesktopProcessInfo *pi)'),
    WaitForSingleObject: kernel32.func('uint32_t __stdcall WaitForSingleObject(void *h, uint32_t ms)'),
    GetExitCodeProcess: kernel32.func('bool __stdcall GetExitCodeProcess(void *h, _Out_ uint32_t *code)'),
    CloseHandle: kernel32.func('bool __stdcall CloseHandle(void *h)'),
    GetLastError: kernel32.func('uint32_t __stdcall GetLastError()'),
  };
  return fns;
}

/** Run `commandLine` there and wait for it (blocking). Returns its exit code; throws if it cannot start. */
function runOnHiddenDesktop(commandLine, timeoutMs = 180000) {
  const f = load();
  const name = 'WhippetTest' + process.pid;
  const GENERIC_ALL = 0x10000000;
  const WAIT_TIMEOUT = 0x102;
  const desk = f.CreateDesktopW(name, null, null, 0, GENERIC_ALL, null);
  if (!desk) throw new Error('CreateDesktop failed, error ' + f.GetLastError());
  try {
    const pi = {};
    const si = { cb: koffi.sizeof(f.STARTUPINFOW), lpDesktop: 'WinSta0\\' + name };
    if (!f.CreateProcessW(null, commandLine, null, null, false, 0, null, null, si, pi)) {
      throw new Error('CreateProcess failed, error ' + f.GetLastError());
    }
    try {
      if (f.WaitForSingleObject(pi.hProcess, timeoutMs) === WAIT_TIMEOUT) {
        // By its PID with /T, so the dialogs it started go too rather than living on, unseen, on the desktop.
        spawnSync('taskkill', ['/PID', String(pi.dwProcessId), '/T', '/F'], { stdio: 'ignore' });
        f.WaitForSingleObject(pi.hProcess, 5000);
      }
      const code = [0];
      f.GetExitCodeProcess(pi.hProcess, code);
      return code[0];
    } finally {
      f.CloseHandle(pi.hThread);
      f.CloseHandle(pi.hProcess);
    }
  } finally {
    f.CloseDesktop(desk);
  }
}

module.exports = { runOnHiddenDesktop };
