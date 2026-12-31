using Jellyfin.Data;
using MediaBrowser.Model.Dto;
using MediaBrowser.Model.Querying;
using MediaBrowser.Model.Search;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Entities.Movies;
using Jellyfin.Data.Queries;
using Jellyfin.Database.Implementations.Entities.Security;
using Jellyfin.Data.Enums;
using MediaBrowser.Controller.Entities;
using Jellyfin.Database.Implementations;
using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Devices;
using MediaBrowser.Controller.Session;
using MediaBrowser.Model.Cryptography;
using MediaBrowser.Model.Globalization;
using MediaBrowser.Model.Users;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;

namespace Family;

public sealed class Accounts : IDisposable
{
    private readonly IUserManager users;
    private readonly ILocalizationManager ratings;
    private readonly ISessionManager sessions;
    private readonly Vault vault;
    private readonly IDbContextFactory<JellyfinDbContext> factory;
    private readonly ICryptoProvider crypto;
    private readonly IDeviceManager devices;
    private readonly MemoryCache checks = new(new MemoryCacheOptions { SizeLimit = 256 });
    private long epoch;
    public Accounts(IUserManager users, ILocalizationManager ratings, ISessionManager sessions, Vault vault,
        IDbContextFactory<JellyfinDbContext> factory, ICryptoProvider crypto, IDeviceManager devices)
    {
        this.users=users; this.ratings=ratings; this.sessions=sessions; this.vault=vault;
        this.devices=devices; this.factory=factory; this.crypto=crypto;
        users.OnUserUpdated+=Changed;
    }
    private void Changed(object? sender,Jellyfin.Data.Events.GenericEventArgs<User> e)=>Invalidate();
    public void Invalidate()=>Interlocked.Increment(ref epoch);
    public void Dispose() { users.OnUserUpdated-=Changed; checks.Dispose(); }
    public User Get(Guid id)=>users.GetUserById(id) ?? throw new Denied();

    public UserPolicy Parent(User u)
    {
        var p=users.GetUserDto(u).Policy;
        // Refuse constraints that the 12.4 policy writer cannot round-trip reliably.
        if (Vault.Managed(u.Username) || string.IsNullOrEmpty(u.Password) || u.MustUpdatePassword ||
            p.IsAdministrator || p.IsDisabled || !p.EnableRemoteAccess || !p.EnableAllDevices ||
            p.AccessSchedules.Length!=0 || p.BlockedMediaFolders.Length!=0 || p.MaxActiveSessions>0 ||
            p.AuthenticationProviderId!="Jellyfin.Server.Implementations.Users.DefaultAuthenticationProvider" ||
            p.MaxParentalRating.HasValue || p.MaxParentalSubRating.HasValue || !p.EnableUserPreferenceAccess)
            throw new Denied("ineligible");
        return p;
    }

    public int[] Thresholds() => ratings.GetParentalRatings().Select(x=>x.RatingScore?.Score)
        .Where(x=>x is >=0 and <=16).Select(x=>x!.Value).Distinct().Order().ToArray();

    private UserPolicy Policy(User owner,Profile m)
    {
        var p=Parent(owner);
        p.IsHidden=true;
        p.EnablePublicSharing=p.EnableSharedDeviceControl=p.EnableRemoteControlOfOtherUsers=false;
        p.EnableAllChannels=p.EnableLiveTvAccess=p.EnableLiveTvManagement=false;
        p.EnabledChannels=[]; p.SyncPlayAccess=SyncPlayUserAccessType.None;
        p.EnableSubtitleManagement=p.EnableLyricManagement=p.EnableCollectionManagement=false;
        p.EnableContentDeletion=p.EnableSyncTranscoding=p.EnableMediaConversion=false;
        p.EnableContentDeletionFromFolders=[];
        p.EnableUserPreferenceAccess=m.Age==0;
        p.EnableContentDownloading &= m.Download;
        p.InvalidLoginAttemptCount=0; p.LoginAttemptsBeforeLockout=3;
        p.BlockedTags=p.BlockedTags.Concat(m.Tags).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        if (m.Age>0)
        {
            if (m.Age is <3 or >17) throw new Denied();
            p.MaxParentalRating=Thresholds().Where(x=>x<=m.Age).Cast<int?>().Max() ?? throw new Denied();
            p.MaxParentalSubRating=0;
            if (!m.Unrated || !Plugin.Options.PermitUnrated) p.BlockUnratedItems=Enum.GetValues<UnratedItem>();
        }
        return p;
    }
    public User Validate(User owner, Profile m)
    {
        var u=Get(m.Id);
        if (!Vault.Managed(m.Login) || u.Username!=m.Login || string.IsNullOrEmpty(u.Password) ||
            Vault.OwnerId(m.Id,m.Login)!=owner.Id || (m.Age>0 && !Plugin.Options.Children)) throw new Denied();
        var expected=Policy(owner,m);
        var actual=users.GetUserDto(u).Policy;
        actual.InvalidLoginAttemptCount=0;
        // No automatic widening when an administrator edits a managed account.
        if (JsonSerializer.Serialize(actual)!=JsonSerializer.Serialize(expected)) throw new Denied("policy");
        return u;
    }

    public bool Guard(Guid user,string login)
    {
        if (!Plugin.Compatible || !Plugin.Options.Enabled) throw new Denied();
        var key=(user,login,Volatile.Read(ref epoch),Plugin.Options.Children,Plugin.Options.PermitUnrated);
        if (checks.TryGetValue(key,out bool required)) return required;
        var id=Vault.OwnerId(user,login);
        var home=vault.Read(id) ?? throw new Denied();
        if (home.Paused) throw new Denied();
        var m=home.Members.Single(x=>x.Id==user && x.Login==login);
        var owner=Get(id);
        Validate(owner,m);
        required=m.Age>0 && (!m.Unrated || !Plugin.Options.PermitUnrated || Parent(owner).BlockUnratedItems.Length>0);
        checks.Set(key,required,new MemoryCacheEntryOptions().SetSize(1).SetAbsoluteExpiration(TimeSpan.FromSeconds(15)));
        return required;
    }

    public async Task<Profile> Provision(User owner, Profile m)
    {
        var policy=Policy(owner,m);
        await vault.Provision.WaitAsync();
        try
        {
            // CreateUserAsync commits an enabled, passwordless user before returning.
            // Insert a disabled native entity with an unknown password in its first transaction.
            await using var db=await factory.CreateDbContextAsync();
            var u=new User($"JFam_{owner.Id:N}_{Guid.NewGuid():N}",policy.AuthenticationProviderId,policy.PasswordResetProviderId)
            {
                InternalId=1+await db.Users.MaxAsync(x=>x.InternalId),
                Password=crypto.CreatePasswordHash(Convert.ToBase64String(RandomNumberGenerator.GetBytes(48))).ToString(),
                EnableNextEpisodeAutoPlay=m.Autoplay
            };
            u.AddDefaultPermissions(); u.AddDefaultPreferences();
            u.SetPermission(PermissionKind.IsDisabled,true);
            u.SetPermission(PermissionKind.IsHidden,true);
            u.SetPermission(PermissionKind.EnableAllFolders,false);
            u.SetPermission(PermissionKind.EnableMediaPlayback,false);
            db.Users.Add(u);
            await db.SaveChangesAsync();
            return m with { Id=u.Id, Login=u.Username };
        }
        finally { vault.Provision.Release(); }
    }

    public async Task Apply(User owner,Profile m)
    {
        var u=Get(m.Id);
        if (u.Username!=m.Login || !Vault.Managed(m.Login) || Vault.OwnerId(m.Id,m.Login)!=owner.Id) throw new Denied();
        var cfg=users.GetUserDto(u).Configuration;
        cfg.EnableNextEpisodeAutoPlay=m.Autoplay;
        await users.UpdateConfigurationAsync(m.Id,cfg);
        await users.UpdatePolicyAsync(m.Id,Policy(owner,m));
        Validate(owner,m);
        Invalidate();
    }
    // Jellyfin 12.4 Logout(Device) logs the raw token. Use the same public device
    // and session operations, scoped to this user, without writing credentials.
    public async Task End(Device device)
    {
        await devices.DeleteDevice(device);
        var active=sessions.Sessions.Where(x=>x.UserId==device.UserId &&
            string.Equals(x.DeviceId,device.DeviceId,StringComparison.OrdinalIgnoreCase)).ToArray();
        foreach (var session in active) await sessions.ReportSessionEnded(session.Id);
    }

    public async Task Revoke(Guid userId, string? deviceId=null)
    {
        var list=devices.GetDevices(new DeviceQuery{ UserId=userId, DeviceId=deviceId }).Items;
        foreach (var d in list) await End(d);
    }

    public async Task Disable(Profile m)
    {
        var u=Get(m.Id);
        if (u.Username!=m.Login || !Vault.Managed(m.Login)) throw new Denied();
        var policy=users.GetUserDto(u).Policy;
        if (policy.IsAdministrator) throw new Denied();
        policy.IsDisabled=true;
        await users.UpdatePolicyAsync(m.Id,policy);
        Invalidate();
        await Revoke(m.Id);
    }
}

// No route rewriting or media buffering. Ordinary accounts exit immediately.
public sealed class ProfileGuard : IAuthorizationFilter, IResultFilter
{
    private bool strict;
    private static bool Rated(string? official,string? custom) =>
        !string.IsNullOrWhiteSpace(official) || !string.IsNullOrWhiteSpace(custom);
    private static bool Visible(BaseItemDto dto) =>
        dto.Type is not (BaseItemKind.Movie or BaseItemKind.Series or BaseItemKind.Episode)
        || Rated(dto.OfficialRating,dto.CustomRating);

    // Episode DTOs can inherit access from a rated series without their own rating.
    // Filter only materialised pages. Never enumerate the library or read a response stream.
    public void OnResultExecuting(ResultExecutingContext context)
    {
        if (!strict || context.Result is not ObjectResult result) return;
        switch(result.Value)
        {
            case QueryResult<BaseItemDto> page:
                int before=page.Items.Count;
                page.Items=page.Items.Where(Visible).ToArray();
                page.TotalRecordCount=Math.Max(0,page.TotalRecordCount-(before-page.Items.Count));
                break;
            case IEnumerable<BaseItemDto> items:
                result.Value=items.Where(Visible).ToArray();
                break;
            case BaseItemDto dto when !Visible(dto):
                context.Result=new StatusCodeResult(403);
                break;
            case SearchHintResult hints:
                // Hints have no rating field. Episodes remain available through the series page.
                var safe=hints.SearchHints.Where(h=>h.Type!=BaseItemKind.Episode).ToArray();
                result.Value=new SearchHintResult(safe,safe.Length);
                break;
        }
    }
    public void OnResultExecuted(ResultExecutedContext context) { }

    public void OnAuthorization(AuthorizationFilterContext context)
    {
        var c=context.HttpContext;
        var name=c.User.Identity?.Name;
        if (!Vault.Managed(name)) return;
        try
        {
            strict=c.RequestServices.GetRequiredService<Accounts>().Guard(c.User.GetUserId(),name!);
            var controller=context.ActionDescriptor.RouteValues["controller"];
            if (controller is "QuickConnect" or "ApiKey" or "HlsSegment" ||
                (controller=="User" && !HttpMethods.IsGet(c.Request.Method) &&
                 context.ActionDescriptor.RouteValues["action"]!="AuthenticateUserByName"))
                throw new Denied();

            // Validate item visibility before dispatch, including direct play and subtitles.
            var route=c.Request.RouteValues;
            var raw=route["itemId"] ?? route["routeItemId"];
            if (raw!=null || controller is "Videos" or "Audio" or "DynamicHls" or "UniversalAudio")
            {
                if (!Guid.TryParse(raw?.ToString(),out var id) || id==Guid.Empty) throw new Denied();
                var library=c.RequestServices.GetRequiredService<ILibraryManager>();
                var item=library.GetItemById<BaseItem>(id,c.User.GetUserId()) ?? throw new Denied();
                if (strict && item is (Movie or Series or Episode) && !Rated(item.OfficialRating,item.CustomRating)) throw new Denied();
                foreach(var source in c.Request.Query["mediaSourceId"].Concat(
                    new[]{route["mediaSourceId"]?.ToString(),route["routeMediaSourceId"]?.ToString()}))
                    if (!string.IsNullOrEmpty(source) && (!Guid.TryParse(source,out var other) || other!=id))
                        throw new Denied();
            }
        }
        catch { context.Result=new StatusCodeResult(403); }
    }
}
