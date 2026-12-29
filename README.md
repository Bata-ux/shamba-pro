# Shamba Pro

Farm records for animals, milk and eggs, crops, stock, money and tasks. It works without internet, on a phone or a computer, in English, Luganda and Kiswahili.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. Nothing needs setting up: records are kept in the browser. `npm test` checks the calculations and record keeping.

## Switch on accounts and sync

1. Create a project at https://supabase.com.
2. In its SQL editor, run [`supabase/schema.sql`](supabase/schema.sql).
3. Under Authentication > URL Configuration, set the Site URL to your web address and add `https://your-address/settings` to the redirect URLs.
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, then build again.

Everyone who joins a farm sees and can change everything in it, including money. Only the person who put the farm online can show or replace its join code.

## Switch on the assistant

Set `ANTHROPIC_API_KEY` and `ASSISTANT_MODEL` (see [`.env.example`](.env.example)). In production it answers only signed-in people, 40 questions a day each, so it needs accounts too. Anyone can create an account, so also set a spending limit on the key. A question is sent with a summary of the farm's records; contacts and buyers are left out.

## Put it on the web

Import the repository at https://vercel.com/new and add the variables above. Any host that runs Next.js works.

## Several farms

One device can hold any number of farms. Tap the farm's name to change farm; **All my farms** (`/farms`) sets them side by side. Animals and stock can be moved from one to another, with health records and medicine warnings going along (`lib/farms.ts`).

Each farm has an IndexedDB database of its own, so no record, backup or sync can cross over. Changing farm loads the page again: `db` in `lib/db.ts` is fixed for as long as a page is open, so a save under way cannot land on the wrong farm. The first farm keeps the original database, so nothing had to be converted.

## Organisations

`/programme` shows many farms at once: a district map, milk by month, vaccination, animals passed on and which farms to visit first. It opens on an invented sample, always labelled as one.

A farmer taps **Reports → Share with a programme**, ticks what to share (money is off until ticked) and sends the file. The programme adds the file on its screen. The file holds totals only, never buyers, contacts, notes or single records (`lib/programme.ts`; `tests/insight.test.ts` checks this). Added files stay on that device: there are no organisation accounts on the server yet.

The district map is drawn from Natural Earth, which is public domain.

## How it is built

| Where | What |
|---|---|
| `lib/db.ts` | The device's own database (IndexedDB). Every write goes through `save`. |
| `lib/actions.ts` | Records that cause others: a purchase is also an expense, a treatment uses medicine and sets a reminder. |
| `lib/calc.ts` | All sums and warnings, as plain functions. |
| `lib/cloud.ts` | Sync. The newest edit of a record wins. |
| `lib/lang/` | Translations. The English phrase is the key. |
| `components/forms.tsx` | Every form. |
| `lib/scene/` | The 3D farm. `plants.ts` grows every crop, `world.ts` lays out the land and sets the light by the time of day. |
| `components/farm-scene.tsx` | Shows the 3D farm, a single field or a single animal, and falls back to the simple map. |
| `components/farm-map.tsx` | The simple map: each plot drawn to size with an aerial picture of its crop. |
| `scripts/` | Makes the animal models (`animals.py`) and the aerial pictures (`tiles.ts`) in `public/farm`. |
| `public/sw.js` | Keeps the app available offline. |

Stock levels are never stored. They are the sum of what came in and went out, so two phones can record at once without losing anything.

The ground photographs come from [Poly Haven](https://polyhaven.com) and are free to use (CC0).

The photographs of animals and the banana field are used under [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). The animals were cut out, and some were recoloured or mirrored: [Friesian cow](https://www.flickr.com/photos/usdagov/16802162424) by U.S. Department of Agriculture, [Ankole bull](https://www.flickr.com/photos/richmal/9368120676) by Richard Allen, [Boer goat](https://www.flickr.com/photos/38446022@N00/2317104840) by floodllama, [goat](https://www.flickr.com/photos/30793552@N04/8678051139) by theNerdPatrol, [sheep](https://www.flickr.com/photos/xlibber/3274512265) by xlibber, [hen](https://www.flickr.com/photos/danpappo/15025067126) by Dan Pappo, [turkey](https://www.flickr.com/photos/foxtree1/17344237212) by Tim Schofield, [rabbit](https://www.flickr.com/photos/luagh45/6423077173) by luagh45, [banana field](https://www.flickr.com/photos/rhinman/3757155609) by Rachel Hinman. The main page lists them too, from `lib/photos.ts`.

Avenir Next is a licensed font, so its files are not in this repository. Devices that have it show it; others get Nunito Sans.

Detail pages use `?id=` rather than a path, so the whole interface can be wrapped as a phone app later.
