using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Model.Globalization;

namespace Family;

internal static class Discovery
{
    internal sealed record Pick(Guid Id, string Name, bool Poster, string Group, int Minutes, string Rating, bool Similar);

    // Keep suggestions separate from the authorization policy. Never broaden access to fill a row.
    private static readonly string[] FamilyGenres =
        ["Famille","Familial","Family","Animation","Kids","Enfants","Jeunesse","Children","Dessins animés"];
    private static readonly string[] OlderGenres =
        ["Adventure","Aventure","Comedy","Comédie","Documentary","Documentaire","Fantasy","Fantastique","Science Fiction","Science-Fiction","Sport","Music","Musique"];

    // Extra caution for younger viewers when a family title has a disturbing synopsis.
    private static readonly System.Text.RegularExpressions.Regex SensitivePlot = new(
        @"\b(guerres?|bombardements?|meurtres?|assassinat[s]?|massacres?|torture|suicides?|war|wartime|bombing[s]?|murders?)\b",
        System.Text.RegularExpressions.RegexOptions.IgnoreCase | System.Text.RegularExpressions.RegexOptions.CultureInvariant
        | System.Text.RegularExpressions.RegexOptions.NonBacktracking);

    public static Pick[] Select(ILibraryManager library, IUserDataManager data, ILocalizationManager ratings,
        User user, int age, CancellationToken ct)
    {
        IReadOnlyList<BaseItem> Load(int limit, ItemSortBy sort, string[] genres, bool favorite=false)
        {
            ct.ThrowIfCancellationRequested();
            var query=new InternalItemsQuery(user) {
                Recursive=true,IncludeItemTypes=[BaseItemKind.Movie,BaseItemKind.Series],Genres=genres,
                Limit=limit,OrderBy=[(sort,SortOrder.Descending)],IsFavorite=favorite ? true : null,
                IsPlayed=favorite ? null : false,EnableTotalRecordCount=false
            };
            library.ConfigureUserAccess(query,user);
            return library.GetItemList(query);
        }

        // Two bounded pools keep recent additions from crowding out the rest of the catalog.
        var favorites=Load(12,ItemSortBy.DateCreated,[],true);
        var interests=favorites.SelectMany(i=>i.Genres).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var recent=Load(36,ItemSortBy.DateCreated,age<9 ? FamilyGenres : []);
        var popular=Load(36,ItemSortBy.CommunityRating,age<9 ? FamilyGenres : [..FamilyGenres,..OlderGenres]);
        var pool=recent.Concat(popular).DistinctBy(x=>x.Id).ToArray();
        if (pool.Length==0) return [];
        var state=data.GetUserDataBatch(pool,user);
        var ranked=new List<(BaseItem Item, Pick Card, int Score)>();
        foreach (var item in pool)
        {
            ct.ThrowIfCancellationRequested();
            if (state.TryGetValue(item.Id,out var record) && (record.Played || record.IsFavorite || record.PlaybackPositionTicks>0)) continue;
            var rating=string.IsNullOrWhiteSpace(item.CustomRating)?item.OfficialRating:item.CustomRating;
            if (string.IsNullOrWhiteSpace(rating)) continue;
            var level=ratings.GetRatingScore(rating,item.GetPreferredMetadataCountryCode());
            if (level==null || level.Score>Math.Min(age,16) || level.Score>user.MaxParentalRatingScore) continue;
            var genres=item.Genres.Concat(item.Tags).Select(g=>g.Trim()).ToHashSet(StringComparer.OrdinalIgnoreCase);
            bool Any(params string[] labels)=>genres.Overlaps(labels);
            if (Any("Horror","Horreur","Épouvante","Epouvante","Erotic","Érotique","Adult","Gore","Slasher","True Crime","War","Guerre","Thriller","Crime","Terror","Violence","Public averti")
                || rating.Contains("averti",StringComparison.OrdinalIgnoreCase)) continue;
            bool young=Any("Jeunesse","Kids","Children","Enfants","Préscolaire","Preschool","Petite enfance","Tout-petits","Early learning");
            bool family=young || Any("Family","Famille","Familial");
            bool animated=Any("Animation","Dessins animés","Cartoon");
            bool adventure=Any("Aventure","Adventure","Fantasy","Fantastique");
            bool nature=Any("Nature","Animaux","Animals","Wildlife","Animalier");
            bool learning=Any("Éducatif","Educatif","Educational","Science","Documentary","Documentaire") || nature;
            bool fun=Any("Comedy","Comédie","Comedie","Humour","Humor");
            bool teen=Any("Teen","Ados","Coming of Age","Science Fiction","Science-Fiction","Music","Musique","Sport","Sports");
            bool preschool=Any("Préscolaire","Preschool","Petite enfance","Tout-petits","Early learning");
            int minutes=(int)((item.RunTimeTicks??0)/TimeSpan.TicksPerMinute);
            if (age<6 && !(preschool || young || (family && (animated || nature)))) continue;
            if (age<9 && (!family || Any("Action","Drame","Drama","Suspense","Mystère","Mystery"))) continue;
            if (age<9 && SensitivePlot.IsMatch(item.Overview ?? "")) continue;
            if (age<12 && !family && !(learning && nature)) continue;
            if (age>=12 && !(family || adventure || learning || fun || teen || animated)) continue;
            if (age>=9 && preschool) continue;
            if (age<6 && !preschool && item is not Series && minutes>90) continue;
            bool match=item.Genres.Any(interests.Contains);
            int score=age switch {
                <6 => (preschool?55:0)+(young?22:0)+(animated?15:0)+(minutes is >0 and <=35?25:0),
                <9 => (animated?22:0)+(fun?18:0)+(adventure?10:0)+(preschool?-35:0),
                <12 => (adventure?28:0)+(learning?18:0)+(fun?12:0),
                <15 => (adventure?22:0)+(teen?24:0)+(learning?14:0)+(young?-24:0),
                _ => (teen?28:0)+(learning?22:0)+(fun?15:0)+(young?-35:0)
            };
            score+=(match?18:0)+(int)Math.Clamp(item.CommunityRating??0,0,10);
            string group=preschool?"little":nature?"nature":learning?"learn":adventure?"adventure":fun?"fun":animated?"cartoons":teen?"teen":"family";
            ranked.Add((item,new Pick(item.Id,item.Name,!string.IsNullOrEmpty(item.PrimaryImagePath),group,minutes,rating,match),score));
        }

        var groups=new Dictionary<string,int>();
        var output=new List<Pick>(18);
        foreach (var row in ranked.OrderByDescending(x=>x.Score).ThenBy(x=>x.Item.Id))
        {
            ct.ThrowIfCancellationRequested();
            var n=groups.GetValueOrDefault(row.Card.Group);
            if (n>=6 || !row.Item.IsVisibleStandalone(user)) continue;
            output.Add(row.Card);
            groups[row.Card.Group]=n+1;
            if (output.Count==18) break;
        }
        return output.ToArray();
    }
}
