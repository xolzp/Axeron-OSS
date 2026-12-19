using System;
using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using System.Threading;

class Updater {
    static string Read(string name) { return Environment.GetEnvironmentVariable(name); }
    static void Verify(string file, string digest) {
        using (var sha = SHA256.Create())
        using (var stream = File.OpenRead(file)) {
            var hex = BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", "");
            if (!String.Equals(hex, digest, StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException();
        }
    }
    static Process Start(string path, string args) {
        return Process.Start(new ProcessStartInfo(path, args) {
            WorkingDirectory = Path.GetDirectoryName(path), UseShellExecute = false
        });
    }
    static int Main() {
        string source = Read("BX_SOURCE"), target = Read("BX_TARGET"), digest = Read("BX_HASH");
        string previous = String.IsNullOrEmpty(target) ? Read("BX_OLD") : target;
        if (String.IsNullOrEmpty(source) || String.IsNullOrEmpty(previous)) return 1;
        try {
            using (var parent = Process.GetProcessById(Int32.Parse(Read("BX_PID")))) {
                Console.WriteLine("ready");
                if (!parent.WaitForExit(60000)) return 2;
            }
            foreach (string name in new[]{"PORTABLE_EXECUTABLE_FILE","PORTABLE_EXECUTABLE_DIR","PORTABLE_EXECUTABLE_APP_FILENAME","BX_SOURCE","BX_TARGET","BX_HASH","BX_OLD","BX_PID"})
                Environment.SetEnvironmentVariable(name, null);
            Verify(source, digest);
            if (String.IsNullOrEmpty(target)) {
                using (var setup = Start(source, "/S --updated --force-run")) {
                    setup.WaitForExit();
                    if (setup.ExitCode != 0) throw new IOException();
                }
            } else {
                var temp = target + "." + Guid.NewGuid().ToString("N");
                var backup = temp + ".bak";
                try {
                    File.Copy(source, temp);
                    Verify(temp, digest);
                    for (int i = 0; ; i++) {
                        try { File.Replace(temp, target, backup); break; }
                        catch (IOException) { if (i >= 119) throw; Thread.Sleep(250); }
                    }
                    try { Verify(target, digest); Start(target, ""); }
                    catch { File.Replace(backup, target, null); throw; }
                    try { File.Delete(backup); } catch {}
                } finally { try { File.Delete(temp); } catch {} }
            }
            return 0;
        } catch {
            try { Start(previous, "--bx-update-failed"); } catch {}
            return 1;
        }
    }
}
