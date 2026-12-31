using Jellyfin.Data.Enums;
using Jellyfin.Data.Queries;
using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Devices;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Session;
using MediaBrowser.Model.Globalization;

namespace Family;

public sealed class Command
{
    public string Action {get;set;}="";
    public Guid Id {get;set;}
    public string Name {get;set;}="";
    public int Avatar {get;set;}
    public int Age {get;set;}
    public bool Unrated {get;set;}
    public bool Download {get;set;}
    public bool Autoplay {get;set;}
    public string Tags {get;set;}="";
    public string Pin {get;set;}="";
    public string Password {get;set;}="";
}

[ApiController,Route("Family"),Authorize,ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class FamilyController(Accounts accounts, Vault vault,IUserManager users,ISessionManager sessions,
    IDeviceManager devices,IServerApplicationHost host,ILibraryManager library,IUserDataManager data,ILocalizationManager ratings) : ControllerBase
{
    [HttpGet("ui.js"),HttpGet("ui.css"),AllowAnonymous]
    public IActionResult Asset()
    {
        bool css=Request.Path.Value!.EndsWith(".css",StringComparison.OrdinalIgnoreCase);
        var stream=typeof(Plugin).Assembly.GetManifestResourceStream("Family.Web.ui."+(css?"css":"js"));
        return stream is null ? NotFound() : File(stream,css?"text/css":"application/javascript");
    }

    [HttpGet("Admin"),Authorize(Policy="RequiresElevation")]
    public IActionResult Admin()
    {
        try
        {
            var homes=vault.Keys().Select(id=>vault.Read(id)!).ToList();
            return Ok(new { Version=typeof(Plugin).Assembly.GetName().Version!.ToString(),
                Server=host.ApplicationVersion.ToString(), Plugin.Compatible,Plugin.InitMs,Plugin.Injected,
                Bytes=vault.Size,Turbo=AppDomain.CurrentDomain.GetAssemblies().FirstOrDefault(a=>a.GetName().Name=="Jellyfin.Plugin.Turbo")?.GetName().Version?.ToString(),
                Homes=homes.Select(h=>new { Id=h.Owner, Name=users.GetUserById(h.Owner)?.Username, h.Paused,
                    Count=h.Members.Count+1, Children=h.Members.Count(m=>m.Age>0),h.Failures,h.LockedUntil }) });
        }
        catch {return StatusCode(503,new {Code="store"});}
    }

    [HttpPost("Pause/{id:guid}/{paused:bool}"),Authorize(Policy="RequiresElevation")]
    public async Task<IActionResult> Pause(Guid id,bool paused)
    {
        var gate=vault.Gate(id);
        await gate.WaitAsync(HttpContext.RequestAborted);
        try
        {
            var home=vault.Read(id);
            if (home==null) return NotFound();
            home.Paused=paused;
            vault.Save(home);
            accounts.Invalidate();
            foreach (var m in home.Members) await accounts.Revoke(m.Id);
            return NoContent();
        }
        finally {gate.Release();}
    }

    [HttpGet("Me")]
    public Task<IActionResult> Me()=>Execute(null);

    [HttpGet("Discover")]
    public Task<IActionResult> Discover()=>Execute(null,true);

    [HttpPost("Profiles"),RequestSizeLimit(8192),Consumes("application/json")]
    public Task<IActionResult> Profiles([FromBody]Command input)=>Execute(input);

    private async Task<IActionResult> Execute(Command? cmd, bool discover=false)
    {
        if (!Plugin.Compatible || !Plugin.Options.Enabled || User.GetIsApiKey() || User.GetUserId()==Guid.Empty)
            return StatusCode(403);
        var uid=User.GetUserId();
        var login=User.Identity?.Name??"";
        var token=User.GetToken();
        if (string.IsNullOrEmpty(token)) return Unauthorized();
        var id=Vault.OwnerId(uid,login);
        var gate=vault.Gate(id);
        if (!await gate.WaitAsync(3000,HttpContext.RequestAborted)) return StatusCode(429);
        bool worker=false;
        try
        {
            var device=devices.GetDevices(new DeviceQuery{ AccessToken=token,Limit=1 }).Items.SingleOrDefault();
            if (device==null || device.UserId!=uid || device.DeviceId!=User.GetDeviceId()) throw new Denied();
            var owner=accounts.Get(id);
            var rights=accounts.Parent(owner);
            var home=vault.Read(id);
            bool primary=uid==id;
            if (home?.Paused==true || (!primary && home?.Members.Any(x=>x.Id==uid && x.Login==login)!=true))
                throw new Denied();
            var cfg=Plugin.Options;
            var limit=Math.Clamp(cfg.Limit,1,12);
            if (discover)
            {
                var member=home?.Members.SingleOrDefault(x=>x.Id==uid);
                if (primary || member is not {Age:>0} || !cfg.Kids) throw new Denied();
                var kid=accounts.Validate(owner,member);
                worker=await vault.Workers.WaitAsync(1500,HttpContext.RequestAborted);
                if (!worker) return StatusCode(429);
                return Ok(new { Items=Discovery.Select(library,data,ratings,kid,member.Age,HttpContext.RequestAborted) });
            }
            if (cmd==null)
            {
                return Ok(new { Current=uid,Owner=id,Name=owner.Username,CanManage=primary && cfg.SelfService,
                    Thresholds=primary ? accounts.Thresholds() : [], Limit=limit, HasPin=home!=null,cfg.Children,cfg.Kids,PermitUnrated=primary && cfg.PermitUnrated,
                    CanDownload=primary && rights.EnableContentDownloading,
                    Members=(home?.Members??[]).Where(x=>cfg.Children || x.Age==0).Select(x=>new {
                        x.Id,x.Name,x.Avatar,Age=primary?x.Age:x.Age>0?1:0,
                        Unrated=primary && x.Unrated, Download=primary && x.Download,
                        Autoplay=primary && x.Autoplay, Tags=primary?x.Tags:[] }) });
            }
            worker=await vault.Workers.WaitAsync(1500,HttpContext.RequestAborted);
            if (!worker) return StatusCode(429);
            var target=home?.Members.SingleOrDefault(m=>m.Id==cmd.Id);
            var ip=HttpContext.Connection.RemoteIpAddress?.ToString() ?? throw new Denied();
            async Task Confirm()
            {
                if (string.IsNullOrEmpty(cmd.Password) || cmd.Password.Length>512) throw new Denied("password");
                try
                {
                    if ((await users.AuthenticateUser(owner.Username,cmd.Password,ip,false))?.Id!=id) throw new Denied();
                }
                catch {throw new Denied("password");}
            }
            if (cmd.Action=="switch")
            {
                if (home==null || cmd.Id==uid || (target==null && cmd.Id!=id)) throw new Denied();
                if (target==null || target.Age==0) home.Verify(cmd.Pin,vault);
                if (target==null) await Confirm();
                var to=target==null ? owner : accounts.Validate(owner,target);
                var request=new AuthenticationRequest{UserId=to.Id,Username=to.Username,App=device.AppName,
                    AppVersion=device.AppVersion,DeviceId=device.DeviceId,DeviceName=device.DeviceName,RemoteEndPoint=ip};
                await accounts.End(device);
                await accounts.Revoke(to.Id,device.DeviceId);
                if (devices.GetDevices(new DeviceQuery{AccessToken=token,Limit=1}).Items.Count!=0) throw new Denied();
                return Ok(await sessions.AuthenticateDirect(request));
            }
            if (!primary || !cfg.SelfService) throw new Denied();
            if (cmd.Action=="reset" && home!=null)
            {
                await Confirm();
                home.SetPin(cmd.Pin);
                vault.Save(home);
                foreach(var m in home.Members) await accounts.Revoke(m.Id);
                return NoContent();
            }
            if (home==null)
            {
                if (cmd.Action!="add") throw new Denied();
                await Confirm();
                home=new Home {Owner=id};
                home.SetPin(cmd.Pin);
            }
            else home.Verify(cmd.Pin,vault);
            if (cmd.Action=="history" && target is {Age:>0})
            {
                var kid=accounts.Validate(owner,target);
                var items=library.GetItemList(new InternalItemsQuery(kid){Recursive=true,IsPlayed=true,
                    IncludeItemTypes=[BaseItemKind.Movie,BaseItemKind.Episode],Limit=12,
                    OrderBy=[(ItemSortBy.DatePlayed,SortOrder.Descending)]});
                var logs=data.GetUserDataBatch(items,kid);
                return Ok(items.Where(i=>i.IsVisibleStandalone(owner) && i.IsVisibleStandalone(kid))
                    .Select(i=>new { i.Name, Date=logs.GetValueOrDefault(i.Id)?.LastPlayedDate }));
            }
            if (cmd.Action=="remove" && target!=null)
            {
                await Confirm();
                await accounts.Disable(target);
                home.Members.Remove(target);
                vault.Save(home);
                return NoContent();
            }
            if (cmd.Action is not ("add" or "edit") || cmd.Name.Trim().Length is <1 or >24 ||
                cmd.Name.Any(char.IsControl) || cmd.Avatar is <0 or >7 || (cmd.Age!=0 && cmd.Age is <3 or >17)
                || (cmd.Age>0 && !cfg.Children) || (cmd.Unrated && !cfg.PermitUnrated)
                || cmd.Tags.Length>320 || cmd.Tags.Contains('|') || cmd.Tags.Any(char.IsControl))
                throw new Denied("input",400);
            var edited=new Profile(Guid.Empty,"",cmd.Name.Trim(),cmd.Avatar,cmd.Age,cmd.Unrated,
                cmd.Download && rights.EnableContentDownloading,cmd.Autoplay,
                cmd.Tags.Split(',',StringSplitOptions.TrimEntries|StringSplitOptions.RemoveEmptyEntries));
            if (cmd.Action=="add")
            {
                if (home.Members.Count+1>=limit) throw new Denied("full",409);
                edited=await accounts.Provision(owner,edited);
                home.Members.Add(edited);
            }
            else
            {
                if (target==null || (target.Age==0)!=(cmd.Age==0)) throw new Denied();
                accounts.Validate(owner,target);
                await accounts.Disable(target);
                edited=edited with {Id=target.Id,Login=target.Login};
                home.Members[home.Members.IndexOf(target)]=edited;
            }
            vault.Save(home);
            accounts.Invalidate();
            try { await accounts.Apply(owner,edited); }
            catch {await accounts.Disable(edited); throw;}
            return Ok(new {edited.Id});
        }
        catch (Denied e) {return StatusCode(e.Status,new {e.Code});}
        catch (Exception) {return StatusCode(503,new { Code="unavailable" });}
        finally { if(worker) vault.Workers.Release(); gate.Release(); }
    }
}
