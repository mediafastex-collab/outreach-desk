# LinkedIn Content Tracker: architecture (draft for review)

A new **Content** module in Outreach Desk. It logs every LinkedIn post that goes out for a client, along with its pillars, post type, date, time, URL and engagement numbers. Monthly reports come straight from it.

## 1. What gets stored

### Per client: content setup (inside the existing client document)
```
client.content = {
  pillars:  [{ id, name, color, monthlyTarget? }],   // made by you per client, no built-in list
  accounts: [{ id, name, kind: 'person'|'page', url }] // whose profile/page posts go out from
}
```
- **Pillars** are created for each client (for example "Thought leadership", "Case study", "Behind the scenes"). The tool doesn't supply any preset pillars.
- **Post types** are a fixed short list shared by everyone: Text, Image, Carousel / Document, Video, Poll, Article, Newsletter, Repost.

### Per post: one new document
Stored as `clients/{clientId}/posts/{postId}`, using the same storage, sync and access rules as prospects.
```
{
  id, clientId, accountId,
  url,                       // LinkedIn post URL
  postedOn: '2026-11-27',    // date
  postedAt: '10:30',         // time (IST)
  type: 'video',
  pillarIds: ['pl_a','pl_b'],// one or more pillars
  hook: 'First line / title',
  status: 'published',       // published | scheduled | draft
  metrics: { impressions, reactions, comments, reposts, clicks, videoViews, followersGained },
  metricsOn: '2026-11-30',   // date the numbers were last updated
  history: [{ on, ...metrics }], // optional snapshots (e.g. day 1, day 7, day 30)
  notes, createdBy, createdAt, updatedAt
}
```
**Derived, not stored:**
- Engagements = reactions + comments + reposts + clicks
- Engagement rate = engagements ÷ impressions

**Paste the URL, and the date and time fill in by themselves.** A LinkedIn post URL contains the post's ID (`activity:7400…`), and that ID encodes the exact time the post was published. So pasting the link is usually all it takes.

## 2. Screens

The sidebar gets a new item, **Content**. It follows the client workspace switch, just like Prospects does.

1. **Posts** (table)
   - Columns: date and time, account, hook (linked to the post URL), type, pillars, impressions, engagements, engagement rate.
   - Filters: period (This month, Last month, Last 7 days, Custom), pillar, type, account, and search.
   - **Add post** opens a small form: paste URL → date and time fill in → pick type → tick pillars → enter numbers (optional).
   - **Update numbers** lets you edit all posts' metrics in one grid, so you can fill them in quickly once a week.
2. **Calendar** (month grid): one chip per post, coloured by pillar, so gaps and posting rhythm are easy to see.
3. **Report** (per client, per month):
   - Total posts, plus posts by pillar against target (e.g. "Thought leadership 6 / 8").
   - A pillar × type grid (how many video posts per pillar, and so on).
   - Totals for impressions, engagements and engagement rate, with the change from last month.
   - Best pillar and best post type by engagement rate.
   - Top 5 posts.
   - Best day of the week and time slot.
   - Exports: **Print / PDF** for the client, and **Export CSV**.

## 3. Access (same roles as today)
| Role | Content |
|---|---|
| Admin, Manager | Everything, including editing pillars and accounts |
| Member | Add and edit posts and numbers |
| Viewer | View only (good for a client login) |

Client access works as it does now: people only see content for the clients they're given.

## 4. Changes to existing code (small)
- Server: allow the `clients/{id}/posts/{id}` path, using the same read and write checks as prospects.
- Store: keep posts in their own collection alongside prospects.
- New file `app/content.js` for the three screens, plus a sidebar entry.
- Nothing in prospects, sequences, Today or Focus run changes.

## 5. Later (not in the first build)
- Import a LinkedIn analytics export (CSV/XLSX) to fill in numbers in bulk.
- Scheduled and draft posts as a simple content calendar.
- A follower count per month for growth in the report.
