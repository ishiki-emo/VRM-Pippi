using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;
using System.Reflection;
using System.Text.Json;
using System.IO.Compression;
using System.Diagnostics;
using Microsoft.Win32;
namespace Peek;

class Viewer : Form
{
    [STAThread]
    static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new Viewer(args.FirstOrDefault()));
    }
    WebView2 web = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(242, 243, 248) };
    const string root = "https://peek.invalid/";
    Viewer(string? path)
    {
        Text = "VRM Pippi"; Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(1050, 762); MinimumSize = new Size(720, 540);
        var settingsDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "VrmPeek");
        var windowFile = Path.Combine(settingsDir, "window.json");
        try
        {
            var saved = JsonSerializer.Deserialize<int[]>(File.ReadAllText(windowFile));
            if (saved is { Length: 5 })
            {
                var rect = new Rectangle(saved[0], saved[1], saved[2], saved[3]);
                if (Screen.AllScreens.Any(s => s.WorkingArea.IntersectsWith(rect)))
                {
                    var area = Screen.FromRectangle(rect).WorkingArea;
                    rect.Width = Math.Min(rect.Width, area.Width);
                    rect.Height = Math.Min(rect.Height, area.Height);
                    rect.X = Math.Clamp(rect.X, area.Left, area.Right - rect.Width);
                    rect.Y = Math.Clamp(rect.Y, area.Top, area.Bottom - rect.Height);
                    StartPosition = FormStartPosition.Manual; Bounds = rect;
                    if (saved[4] == 1) WindowState = FormWindowState.Maximized;
                }
            }
        }
        catch (Exception) { }
        void SaveWindow(object? sender, EventArgs e)
        {
            if (!Visible || WindowState == FormWindowState.Minimized) return;
            var r = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            try { Directory.CreateDirectory(settingsDir); File.WriteAllText(windowFile, JsonSerializer.Serialize(new[] { r.Left, r.Top, r.Width, r.Height, WindowState == FormWindowState.Maximized ? 1 : 0 })); } catch (Exception) { }
        }
        ResizeEnd += SaveWindow; FormClosing += SaveWindow;

        Controls.Add(web);
        FileStream? activeModel = null;
        FormClosed += (_, _) => activeModel?.Dispose();
        Shown += async (_, _) =>
        {
            try
            {
                var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "VrmPeek", "WebView"));
                await web.EnsureCoreWebView2Async(env);
                var core = web.CoreWebView2;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.IsZoomControlEnabled = false;
                core.Settings.AreBrowserAcceleratorKeysEnabled = false;
                core.NavigationStarting += (_, e) => e.Cancel = e.Uri != root;
                core.NewWindowRequested += (_, e) => e.Handled = true;
                core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
                core.WebResourceRequested += (_, e) =>
                {
                    var uri = e.Request.Uri;
                    if (!uri.StartsWith("http")) return;
                    try
                    {
                        if (uri == root || uri == root + "app.js")
                        {
                            bool html = uri == root;
                            using var input = Assembly.GetExecutingAssembly().GetManifestResourceStream(html ? "index.html" : "app.gz")!;
                            var data = new MemoryStream();
                            if (html) input.CopyTo(data); else new GZipStream(input, CompressionMode.Decompress).CopyTo(data);
                            data.Position = 0;
                            e.Response = env.CreateWebResourceResponse(data, 200, "OK", "Content-Type: " + (html ? "text/html; charset=utf-8" : "application/javascript") + "\r\nCache-Control: no-store");
                            return;
                        }
                        if (uri == root + "model" && path != null && Path.GetExtension(path).Equals(".vrm", StringComparison.OrdinalIgnoreCase))
                        {
                            var file = File.OpenRead(path);
                            try
                            {
                                if (file.Length > 512L * 1024 * 1024)
                                {
                                    file.Dispose();
                                    e.Response = env.CreateWebResourceResponse(null, 413, "Too Large", "");
                                    return;
                                }
                                // WebView2 reads the stream after this callback returns.
                                e.Response = env.CreateWebResourceResponse(file, 200, "OK", $"Content-Type: application/octet-stream\r\nContent-Length: {file.Length}\r\nCache-Control: no-store");
                                activeModel = file;
                            }
                            catch { file.Dispose(); throw; }
                            return;
                        }
                    }
                    catch (Exception) { }
                    e.Response = env.CreateWebResourceResponse(null, 404, "Missing", "");
                };
                core.WebMessageReceived += async (_, e) =>
                {
                    if (e.Source != root) return;
                    var msg = e.TryGetWebMessageAsString();
                    if (msg == "model-read")
                    {
                        activeModel?.Dispose();
                        activeModel = null;
                        return;
                    }
                    if (msg == "clear-cache")
                    {
                        string result;
                        try
                        {
                            await core.Profile.ClearBrowsingDataAsync(CoreWebView2BrowsingDataKinds.DiskCache);
                            result = "ディスクキャッシュを削除しました。";
                        }
                        catch { result = "ディスクキャッシュを削除できませんでした。"; }
                        if (!IsDisposed) MessageBox.Show(this, result, "VRM Pippi");
                        return;
                    }
                    if (msg == "defaults")
                    {
                        try
                        {
                            const string page = "ms-settings:defaultapps";
                            var registered = Registry.GetValue(@"HKEY_CURRENT_USER\Software\RegisteredApplications", "VRMPeek", null) != null;
                            var target = registered && OperatingSystem.IsWindowsVersionAtLeast(10, 0, 22000)
                                ? page + "?registeredAppUser=VRMPeek" : page;
                            Process.Start(new ProcessStartInfo(target) { UseShellExecute = true });
                        }
                        catch (Exception)
                        {
                            MessageBox.Show(this, "Windows の「設定」→「アプリ」→「既定のアプリ」で .vrm を検索してください。", "VRM Pippi");
                        }
                        return;
                    }
                    if (msg.StartsWith("title:")) Text = Path.GetFileName(msg.Substring(6)) + "  —  VRM Pippi";
                    if (msg == "ready" && path != null) core.PostWebMessageAsString(Path.GetFileName(path));
                };
                core.Navigate(root);
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "VRM Pippi"); Close(); }
        };
    }
}
