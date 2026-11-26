# An Open dialog whose button an app has relabelled, as Office's Insert Picture does: Windows' own
# IFileOpenDialog with SetOkButtonLabel, which WinForms' OpenFileDialog cannot do. For manual-file-dialog.cjs.
# Prints PICKED:<path> when a file is chosen.
param([string]$Folder, [string]$Label = 'Insert')

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

[ComImport, Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IShellItem {
  void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppv);
  void GetParent(out IShellItem ppsi);
  void GetDisplayName(uint sigdnName, [MarshalAs(UnmanagedType.LPWStr)] out string ppszName);
  void GetAttributes(uint sfgaoMask, out uint psfgaoAttribs);
  void Compare(IShellItem psi, uint hint, out int piOrder);
}

[ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IFileDialog {
  [PreserveSig] int Show(IntPtr parent);
  void SetFileTypes(uint cFileTypes, IntPtr rgFilterSpec);
  void SetFileTypeIndex(uint iFileType);
  void GetFileTypeIndex(out uint piFileType);
  void Advise(IntPtr pfde, out uint pdwCookie);
  void Unadvise(uint dwCookie);
  void SetOptions(uint fos);
  void GetOptions(out uint pfos);
  void SetDefaultFolder(IShellItem psi);
  void SetFolder(IShellItem psi);
  void GetFolder(out IShellItem ppsi);
  void GetCurrentSelection(out IShellItem ppsi);
  void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string pszName);
  void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string pszName);
  void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
  void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string pszText);
  void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string pszLabel);
  void GetResult(out IShellItem ppsi);
}

[ComImport, Guid("dc1c5a9c-e88a-4dde-a5a1-60f82a20aef7")]
public class FileOpenDialogCoClass {}

public static class RelabelledOpen {
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHCreateItemFromParsingName(string pszPath, IntPtr pbc, ref Guid riid, out IShellItem ppv);

  public static string Run(string folder, string label) {
    var dlg = (IFileDialog)new FileOpenDialogCoClass();
    Guid iid = typeof(IShellItem).GUID;
    IShellItem start;
    SHCreateItemFromParsingName(folder, IntPtr.Zero, ref iid, out start);
    dlg.SetFolder(start);
    dlg.SetOkButtonLabel(label);
    if (dlg.Show(IntPtr.Zero) != 0) return null;
    IShellItem picked;
    dlg.GetResult(out picked);
    string path;
    picked.GetDisplayName(0x80058000, out path); // SIGDN_FILESYSPATH
    return path;
  }
}
'@

$picked = [RelabelledOpen]::Run($Folder, $Label)
if ($picked) { [Console]::Out.Write('PICKED:' + $picked) }
