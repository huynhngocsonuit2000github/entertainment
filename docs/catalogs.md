# Guest video catalogs

Entertainment V11 ships 188 unique videos across seven collections. The catalog favors Vietnamese-language videos and channels that distribute their own or licensed content. The selection is smaller than the 1,000-video target because entries need a public ID and matching title backed by a source.

| Collection | Entries | Target share |
| --- | ---: | ---: |
| Vietnamese music | 93 | 40% |
| Drama and comedy | 25 | 20% |
| International relaxing music | 13 | 10% |
| Travel, food and culture | 21 | 10% |
| Technology | 16 | 10% |
| History and documentaries | 6 | 5% |
| Gaming and anime | 14 | 5% |

## Sources and coverage

Each bundled entry has a `sourceUrl` for YouTube and a `referenceUrl` for its metadata evidence. Vietnamese music uses a recorded YouTube Data API catalog. Other entries use published YouTube Data API snapshots, publisher playlists or channel-feed archives, and research datasets. The catalog includes release dates and durations where the cited record supplies an exact value.

Current YouTube public and embedding status can change. Direct YouTube requests were blocked during this update. The historical listings and publisher references establish the ID and metadata used here. They leave current playback unverified. We excluded videos marked private, non-embeddable, or unavailable in Vietnam where the source supplied those flags. Drama coverage is currently Vietnamese-led. Official TVB, Bao Thanh Thiên, and Journey to the West episodes still need sourcing. Camping, Vietnamese-language technology, and historical documentaries also have room to expand.

## Format

The index at `public/catalogs/index.json` lists the collections. Every bundled file contains a `videos` array and each record carries the YouTube video ID, title, category, topic tags, language, channel, ID-matched YouTube thumbnail and watch URL. The tests validate the manifest, required fields, metadata references in the bundled files, and duplicate IDs.

Custom catalog imports accept this format or a plain array. Each record may contain:

| Field | Values |
| --- | --- |
| `id` or `url` | An 11-character YouTube ID or an HTTPS YouTube video URL |
| `title`, `category`, `channel` | Display text |
| `tags` | An array of strings used for text search and recommendations |
| `language` | `vi`, `en`, `zh`, `ja`, `ko`, `zxx` for no speech, or `und` for other or unspecified |
| `collection` | One of the collection IDs in the bundled index |
| `duration` | `m:ss` or `h:mm:ss` |
| `publishedAt`, `views` | A date or timestamp and a nonnegative integer view count |
| `thumbnail`, `sourceUrl` | HTTPS YouTube URLs that match the video ID |

An entry with only an ID or URL is also accepted. Choose **Settings → Guest catalog** to import, export, or restore the bundled catalog. An import is checked for duplicate IDs and invalid video links before it replaces the active Guest and Random Feed catalog. The Shorts import remains independent.
