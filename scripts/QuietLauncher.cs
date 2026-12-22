using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal static class QuietLauncher {
    static readonly string Root = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Local = Path.Combine(Root, ".local");
    static readonly object Sync = new object();
    static readonly Dictionary<string,DateTime> Last = new Dictionary<string,DateTime>();
    static readonly string Log = Path.Combine(Local, "logs", "custom.log");

    // Never persist command lines, profile locations, messages or raw client output.
    static void Record(string code) {
        lock (Sync) {
            try {
                DateTime now = DateTime.UtcNow, previous;
                if (Last.TryGetValue(code, out previous) && (now-previous).TotalSeconds < 60) return;
                Last[code] = now;
                Directory.CreateDirectory(Path.GetDirectoryName(Log));
                if (File.Exists(Log) && new FileInfo(Log).Length > 256*1024) {
                    if (File.Exists(Log+".1")) File.Replace(Log, Log+".1", null);
                    else File.Move(Log, Log+".1");
                }
                File.AppendAllText(Log, now.ToString("o")+" "+code+Environment.NewLine);
            } catch (IOException) {} catch (UnauthorizedAccessException) {}
        }
    }
    static void Capture(object sender, DataReceivedEventArgs e) {
        string s=e.Data;
        if (String.IsNullOrEmpty(s)) return;
        if (s.Contains("libpng warning")) Record("image-profile-warning");
        else if (s.Contains("Failed to resolve address")) Record("address-resolution-failed");
        else if (s.Contains("notification failed to show")) Record("notification-blocked");
        else if (s.Contains("[agent-cli-version]") && s.Contains("did not start")) Record("cli-probe-failed");
        else if (s.IndexOf("error",StringComparison.OrdinalIgnoreCase)>=0) Record("client-error");
    }
    static ProcessStartInfo Info(string file, string args) {
        return new ProcessStartInfo(file,args) {
            WorkingDirectory=Root, UseShellExecute=false, CreateNoWindow=true,
            RedirectStandardOutput=true, RedirectStandardError=true, RedirectStandardInput=true
        };
    }
    static int Run(bool check, bool official) {
        string ps = Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe");
        string script = Path.Combine(Root, @"scripts\Start-Teams.ps1");
        var info=Info(ps,"-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -File \""+script+"\""+(official?" -Official":"")+(check?" -Check":" -Prepare"));
        info.WindowStyle=ProcessWindowStyle.Hidden;
        if (Directory.Exists(Local)) info.EnvironmentVariables["TEMP"]=info.EnvironmentVariables["TMP"]=Local;
        using (var prep = Process.Start(info))
        using (var client = new Process()) {
            prep.BeginErrorReadLine();
            string plan=null;
            try {
                var timer=Stopwatch.StartNew();
                while (timer.ElapsedMilliseconds < 300000) {
                    var line=prep.StandardOutput.ReadLineAsync();
                    if (!line.Wait(Math.Max(1,300000-(int)timer.ElapsedMilliseconds))) return 36;
                    if (line.Result==null) break;
                    if (!check && line.Result.StartsWith("READY ",StringComparison.Ordinal)) {
                        plan=line.Result.Substring(6); break;
                    }
                }
                if (plan==null) {
                    if (!prep.WaitForExit(3000)) return 36;
                    return prep.ExitCode==0 && !check ? 1 : prep.ExitCode;
                }
                string json=Encoding.UTF8.GetString(Convert.FromBase64String(plan));
                var env=new JavaScriptSerializer().Deserialize<Dictionary<string,string>>(json);
                string exe=env["EXE"];
                var start=Info(exe,"\"--user-data-dir="+env["ORCA_USER_DATA_PATH"]+"\"");
                start.WorkingDirectory=Path.GetDirectoryName(exe);
                env.Remove("EXE");
                foreach (var pair in env) start.EnvironmentVariables[pair.Key]=pair.Value;
                start.EnvironmentVariables.Remove("ORCA_ENVIRONMENT");
                start.EnvironmentVariables.Remove("ORCA_PAIRING_CODE");
                client.StartInfo=start;
                client.OutputDataReceived+=Capture;
                client.ErrorDataReceived+=Capture;
                if (!client.Start()) return 37;
                client.StandardInput.Close();
                client.BeginOutputReadLine();
                client.BeginErrorReadLine();
            } finally {
                // EOF releases the existing PowerShell launch guard after CreateProcess.
                prep.StandardInput.Close();
                if (!prep.WaitForExit(3000)) { try {prep.Kill();} catch (InvalidOperationException) {} }
            }
            Record("started");
            bool early=client.WaitForExit(3000);
            // A daemon may inherit a pipe. Wait on the desktop handle, never its descendants.
            while (!client.WaitForExit(60000)) {}
            Record("exit-"+client.ExitCode);
            return early && client.ExitCode!=0 ? 37 : 0;
        }
    }
    [STAThread]
    static int Main(string[] args) {
        bool check=Array.IndexOf(args,"--check")>=0;
        bool official=Array.IndexOf(args,"--official")>=0;
        if (args.Length!=(check?1:0)+(official?1:0)) return 2;
        int rc;
        try {rc=Run(check,official);} catch (Exception) {rc=1;}
        if (!check && rc!=0) {
            Record("launch-error-"+rc);
            string message;
            switch(rc) {
                case 38: message="官方版和 Teams 内核版本不一致。为保护共用资料，已暂停切换，请先更新适配。";break;
                case 39: message="共用资料备份未通过检查。请确认磁盘空间、Python 3.12 和资料目录。";break;
                case 33: message="Orca 正在运行。请保存工作并从托盘退出后再切换版本。";break;
                case 34: message="旧定制版仍在运行。请先保存工作，并从托盘完全退出旧版。";break;
                case 35: message="未找到团队资料。请检查 .local\\shared-profile.txt 中的目录。";break;
                case 36: message="启动检查超时，请稍后重试。";break;
                case 37: message="Orca 未能正常启动，请检查本机客户端。";break;
                default: message="启动失败，请检查 Windows PowerShell、启动脚本与客户端是否完整。";break;
            }
            MessageBox.Show(message+"\n错误码 "+rc, "Orca Teams", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
        return rc;
    }
}
