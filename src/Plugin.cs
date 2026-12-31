global using Jellyfin.Api.Extensions;
global using MediaBrowser.Controller.Library;
global using Microsoft.AspNetCore.Mvc;
global using Microsoft.AspNetCore.Authorization;
global using Microsoft.AspNetCore.Http;
global using System.Diagnostics;
global using System.Security.Cryptography;
global using System.Text.Json;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using System.Text;

namespace Family;

public sealed class Settings : BasePluginConfiguration
{
    public bool Enabled { get; set; }
    public bool Children { get; set; }
    public int Limit { get; set; } = 5;
    public bool SelfService { get; set; } = true;
    public bool Kids { get; set; } = true;
    public bool Web { get; set; } = true;
    public bool PermitUnrated { get; set; }
}

public sealed class Plugin : BasePlugin<Settings>, IHasWebPages
{
    internal static Plugin? Instance;
    internal static Settings Options => Instance?.Configuration ?? new();
    internal static bool Compatible;
    internal static long Injected;
    internal static double InitMs;
    public Plugin(IApplicationPaths paths, IXmlSerializer xml) : base(paths, xml) => Instance = this;
    public override string Name => "Jellyfin Family";
    public override Guid Id => new("18a34374-8495-4669-9f95-070948fd9088");
    public override string Description => "Profils familiaux et espace Kids • Version de test";
    public IEnumerable<PluginPageInfo> GetPages() =>
        [new() { Name="JellyfinFamily", DisplayName=Name, EmbeddedResourcePath="Family.Web.admin.html" }];
}

public sealed class Registration : IPluginServiceRegistrator
{
    public void RegisterServices(IServiceCollection services, IServerApplicationHost host)
    {
        long start = Stopwatch.GetTimestamp();
        Plugin.Compatible = host.ApplicationVersion is { Major:12, Minor:4, Build:0 };
        services.AddSingleton<Vault>();
        services.AddSingleton<Accounts>();
        services.AddSingleton<IStartupFilter, WebShell>();
        services.Configure<MvcOptions>(x => x.Filters.Add<ProfileGuard>(int.MinValue));
        Plugin.InitMs = Stopwatch.GetElapsedTime(start).TotalMilliseconds;
    }
}

public sealed class WebShell : IStartupFilter
{
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
    {
        app.Use(async (ctx, run) =>
        {
            var r = ctx.Request;
            var path = r.Path.Value ?? "";
            if (!HttpMethods.IsGet(r.Method) || !(path.EndsWith("/web/index.html",StringComparison.OrdinalIgnoreCase)
                || path.EndsWith("/web/",StringComparison.OrdinalIgnoreCase)) ||
                !Plugin.Compatible || !Plugin.Options.Enabled || !Plugin.Options.Web || r.Headers.ContainsKey("Range"))
            {
                await run(); return;
            }
            foreach (var name in new[]{"Accept-Encoding","If-None-Match","If-Modified-Since"}) r.Headers.Remove(name);
            var response = ctx.Response;
            var original = response.Body;
            using var buffer = new MemoryStream();
            response.Body = buffer;
            try { await run(); }
            finally { response.Body = original; }
            var bytes = buffer.ToArray();
            if (!response.HasStarted && response.StatusCode == 200 && bytes.Length < 1024*1024
                && response.ContentType?.StartsWith("text/html", StringComparison.OrdinalIgnoreCase)==true
                && !response.Headers.ContainsKey("Content-Encoding"))
            {
                var html = Encoding.UTF8.GetString(bytes);
                var index = html.LastIndexOf("</body>",StringComparison.OrdinalIgnoreCase);
                if (index >= 0 && !html.Contains("Family/ui.js",StringComparison.Ordinal))
                {
                    bytes = Encoding.UTF8.GetBytes(html.Insert(index,"<script defer src=\"../Family/ui.js\"></script>"));
                    response.ContentLength = bytes.Length;
                    response.Headers.Remove("ETag");
                    response.Headers.Remove("Last-Modified");
                    response.Headers.CacheControl = "no-store";
                    Interlocked.Increment(ref Plugin.Injected);
                }
            }
            await original.WriteAsync(bytes,ctx.RequestAborted);
        });
        next(app);
    };
}
