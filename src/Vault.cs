using MediaBrowser.Common.Configuration;
using System.Text.RegularExpressions;

namespace Family;

public sealed record Profile(Guid Id, string Login, string Name, int Avatar, int Age, bool Unrated,
    bool Download, bool Autoplay, string[] Tags);
public sealed class Home
{
    public int Schema { get; set; } = 1;
    public Guid Owner { get; set; }
    public List<Profile> Members { get; set; } = [];
    public string Salt { get; set; } = "";
    public string Digest { get; set; } = "";
    public int Failures { get; set; }
    public DateTimeOffset LockedUntil { get; set; }
    public bool Paused { get; set; }

    private byte[] Derive(string pin) => Rfc2898DeriveBytes.Pbkdf2(pin,Convert.FromBase64String(Salt),600000,HashAlgorithmName.SHA256,32);
    public void SetPin(string pin)
    {
        if (!Regex.IsMatch(pin,@"\A[0-9]{6}\z")) throw new Denied("pinFormat",400);
        Salt = Convert.ToBase64String(RandomNumberGenerator.GetBytes(24));
        Digest = Convert.ToBase64String(Derive(pin));
        Failures=0; LockedUntil=default;
    }
    public void Verify(string pin, Vault vault)
    {
        if (LockedUntil > DateTimeOffset.UtcNow) throw new Denied("locked",429);
        if (pin.Length!=6 || !CryptographicOperations.FixedTimeEquals(Derive(pin),Convert.FromBase64String(Digest)))
        {
            if (++Failures>=5) { LockedUntil=DateTimeOffset.UtcNow.AddMinutes(15); Failures=0; }
            vault.Save(this);
            throw new Denied("pin");
        }
        if (Failures!=0 || LockedUntil!=default) { Failures=0; LockedUntil=default; vault.Save(this); }
    }
}

public sealed class Denied(string code="denied",int status=403) : Exception
{
    public string Code => code;
    public int Status => status;
}

public sealed class Vault(IApplicationPaths paths)
{
    private readonly string root = Path.Combine(paths.DataPath,"Family");
    private readonly SemaphoreSlim[] gates = Enumerable.Range(0,32).Select(_=>new SemaphoreSlim(1,1)).ToArray();
    public SemaphoreSlim Gate(Guid id) => gates[id.ToByteArray()[0]%gates.Length];
    public SemaphoreSlim Workers { get; } = new(2,2);
    public SemaphoreSlim Provision { get; } = new(1,1);
    public static bool Managed(string? login) => login?.StartsWith("JFam_",StringComparison.OrdinalIgnoreCase)==true;
    public static Guid OwnerId(Guid user,string login)
    {
        if (!Managed(login)) return user;
        return login.Length==70 && Guid.TryParseExact(login.AsSpan(5,32),"N",out var id) ? id : throw new Denied();
    }
    private string FileName(Guid id) => Path.Combine(root,id.ToString("N")+".json");
    public IEnumerable<Guid> Keys() => Directory.Exists(root) ? Directory.EnumerateFiles(root,"*.json")
        .Select(p=>Guid.ParseExact(Path.GetFileNameWithoutExtension(p),"N")) : [];
    public long Size => Directory.Exists(root) ? Directory.EnumerateFiles(root).Sum(p=>new FileInfo(p).Length) : 0;
    public Home? Read(Guid id)
    {
        string path=FileName(id);
        if (!File.Exists(path) && !File.Exists(path+".bak")) return null;
        var h=JsonSerializer.Deserialize<Home>(File.ReadAllBytes(path));
        if (h is not { Schema:1 } || h.Owner!=id || h.Members.Count>11 || h.Members.Any(x=>x.Id==id ||
            !Managed(x.Login) || OwnerId(x.Id,x.Login)!=id) || h.Members.DistinctBy(x=>x.Id).Count()!=h.Members.Count ||
            Convert.FromBase64String(h.Digest).Length!=32 || Convert.FromBase64String(h.Salt).Length!=24)
            throw new InvalidDataException();
        return h;
    }
    // Called only under the household lock. Never silently resurrect a stale PIN or policy.
    public void Save(Home h)
    {
        Directory.CreateDirectory(root);
        var path=FileName(h.Owner);
        var tmp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
        try
        {
            using (var stream=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None))
            {
                if (!OperatingSystem.IsWindows()) File.SetUnixFileMode(tmp,UnixFileMode.UserRead|UnixFileMode.UserWrite);
                JsonSerializer.Serialize(stream,h);
                stream.Flush(true);
            }
            if (File.Exists(path)) File.Replace(tmp,path,path+".bak");
            else File.Move(tmp,path);
        }
        finally { File.Delete(tmp); }
    }
}
