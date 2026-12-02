# BOHOL news

A phone-first local news app for Bohol: posts shared by the BOHOL news Facebook Page plus stories from Bohol news sites, sorted into topics (health, crime, agriculture, politics, education, business, tourism, weather and disasters, environment, sports, government and services). Health and disaster stories can become alerts. The app was first built as Bohol Health Watch, so the repo and package name keep that name.

- **Topics:** `backend/lib/classify.php` gives each story the topic with the most keyword matches (English, Cebuano and Tagalog words). Stories with no topic words go to Others.
- **Copyright:** news sites' stories show only the headline, a short excerpt and a link; their photos are not shown (`show_site_images` in `backend/config.github.php`). Page posts are labeled "Shared by BOHOL news", and a post that shares a news link or another Page's post shows "Original source" with a link. The label credits the source; it isn't permission. Only share content on the Page that you have the right to share.
- **Google Play:** see `store/PLAY-STORE-LISTING.md`.

```
web/app.jsx       The app screens in React, shared by the web and Android versions
web/app.html      Page shell and styles the React app is bundled into
data/seed.json    The checked starting reports and health tips
build.py          Bundles React with esbuild and puts the data into the app.
                  Run `npm ci` once, then `python build.py` after editing any of these
build-apk-windows.bat   Builds the APK on Windows
.github/workflows/      Builds the APK on GitHub
backend/          PHP news collector, feed API and admin page
android/          Android Studio project
```

## What has been tested

| Part | Status |
|---|---|
| App screens (React) | Tested in Chrome at phone size, in light and dark, with live feed data and sample Page posts |
| Facebook Page sync | New, edited, deleted, photo-only and album posts tested against a stand-in for the Graph API |
| Collector and classifier | `php backend/tests/run.php` passes |
| Feed API, admin page, app reading live data | Tested together on PHP with SQLite |
| MySQL | **Not tested.** No MySQL server was available. The SQL is kept portable |
| Live feed fetch by the collector | **Not tested from the build machine,** which has no outbound network. Both feed URLs were read successfully with a separate tool on 5 Nov 2026 |
| Android project | Compiled on GitHub Actions (run #3), before the live-news changes. Not yet tested on a phone |
| Live feed flow | Tested locally with sample feeds. Not yet run on GitHub or against the real sites |

## 1. Get the APK and live news (GitHub)

This repo must stay **public**, because the app reads its news from it.

1. Push or upload this folder to `main`, including `.github`, `live` and `android/app/debug.keystore`.
2. **Build APK** runs by itself. Each build is published at
   `https://github.com/Hanes22/BOHOL-HEALTH-WATCH/releases/latest/download/BoholHealthWatch.apk`
3. **Update news** writes `live/feed.json`. GitHub's own cron is throttled and can skip hours, so each run checks the Facebook Page every ~2 minutes and the news sites every ~6 minutes for about 50 minutes, then starts the next run itself. A cron at :07 and :37 restarts the chain if it ever stops. Starting it by hand (the Actions tab, or **Open collector log** in the app's Profile) replaces the running loop and collects right away.
4. If "Update news" can't push, set Settings > Actions > General > Workflow permissions to "Read and write".

The app reads the feed when opened, when reopened, and about every minute while open. Android background checks run about every 15 minutes. GitHub may delay scheduled runs, so updates are not guaranteed to arrive on an exact minute.

### Change figures or alerts
Edit `data/seed.json` on GitHub. The next "Update news" run applies it to everyone, with no new APK. Figures, alert status and manual Official labels come only from that file.

### What publishes automatically
Stories from the feeds in `backend/config.github.php` publish without review, including serious ones. They are labeled News report, except posts from the Provincial Government's site, which are labeled Official.

- **Alerts:** a Bohol story about an outbreak, a rise in cases or a health advisory becomes a Watch. Only an official source can make an Active alert. A single incident, such as one death, stays news. A Watch ends after 14 days with no update.
- **Good news:** free services, recoveries, falling cases and new facilities get a Good news label. Stories about deaths don't.
- **Images:** taken from the feed or the article's sharing image. Stories about deaths or outbreaks get no image. Images load from the publisher and remain their property.
- **Notifications:** stories naming Bohol or its towns can notify phones, subject to each person's Profile choices.

### The BOHOL news Facebook Page
Every post on the **BOHOL news** Page (ID `1448497761679246`) is mirrored into the app: text posts, single photos, albums (up to 10 photos), shared links and videos (shown with their preview picture). **Update news** checks the Page about every 2 minutes. Posts edited on Facebook are updated in the app, and posts deleted from the Page are removed. Each new post can notify phones, following each person's Profile choices. Page posts show the Facebook logo and an "Open this post on Facebook" button; likes and comments stay on Facebook.

It reads the Page through the Graph API with a Page access token kept in the Actions secret `FB_ACCESS_TOKEN`. Never commit the token or paste it in chat. The app's **Profile > Live feed** shows whether the last check worked.

#### Get a Page token that doesn't expire
A token copied straight from Graph API Explorer lasts about an hour and dies when you log out. That is what stopped the feed in November ("The session is invalid because the user logged out"). Make a long-lived one instead:

1. Open [Graph API Explorer](https://developers.facebook.com/tools/explorer/). Choose your Meta app. Under **User or Page**, choose **Get User Access Token** and tick `pages_show_list` and `pages_read_engagement`. Click **Generate Access Token** and allow it for BOHOL news.
2. Open the [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/), paste that token, click **Debug**, then **Extend Access Token** at the bottom. Copy the new token.
3. Back in Graph API Explorer, paste the extended token into **Access Token**, run `GET me/accounts?fields=name,access_token`, and copy the `access_token` shown under BOHOL news.
4. Paste it into the Access Token Debugger to check it says **Expires: Never** and lists the two permissions.
5. In this repo, open **Settings > Secrets and variables > Actions**, edit `FB_ACCESS_TOKEN` and paste the Page token. Copy it from a text box (Ctrl+A, Ctrl+C), not from highlighted text, which can pick up extra characters.
6. Run **Actions > Update news > Run workflow**. A run that is already going keeps the old token until it ends, so always start a new run after changing the secret. The app's Profile > Live feed should then say "connected".

Quicker route, used on 1 Dec 2026: in Graph API Explorer pick **BOHOL news** under **User or Page**, click the blue (i) next to the token, **Open in Access Token Tool**, **Extend Access Token**, then **Debug** on the new token and copy it from the text box. That token lasts about 2 months (the current one until 30 Jan 2027), so renew it before then.

This token keeps working until you change your Facebook password, remove the app, or stop being an admin of the Page. A Page you manage works while the Meta app stays in development mode; other Pages need Meta App Review.

### Other ways to build
`build-apk-windows.bat` or Android Studio also work, using the `android` folder.

## 2. Optional: your own server with admin review

Use this instead of the GitHub feed if you want a person to review serious stories before they appear.

You need PHP 8.1 or newer with PDO, cURL and SimpleXML, plus a MySQL database and HTTPS.

1. Upload `backend/`. Point the web root at `backend/public` so `config.php` can't be reached from the web.
2. Copy `config.sample.php` to `config.php` and fill in the database details.
3. Run `php bin/hash-password.php` and paste the result into `admin_password_hash`.
4. Run `php bin/install.php` once.
5. Add a cron job:
   `*/20 * * * * /usr/bin/php /path/to/backend/bin/collect.php >> /path/to/collect.log 2>&1`
6. Set `BHW_FEED_URL=https://yourdomain.com/feed.php?limit=100` in `android/gradle.properties`, then rebuild.

To try it locally with no MySQL, use `'dsn' => 'sqlite:' . __DIR__ . '/data/bhw.sqlite'`, then run `php -S localhost:8080 -t public`.

## Keeping the dashboard current

The dengue totals and national trend are not collected automatically, because a wrong number here would mislead people. Update them under "Dashboard figures" in `admin.php` from a report you have read. The app shows each figure's dates, age and source.

## How reports flow

1. Every 20 minutes, the collector reads the feeds in `config.php`.
2. It keeps health stories only and skips repeated URLs and near-identical headlines.
3. Routine stories are published with a **News report** label.
4. Stories mentioning an outbreak, death or emergency wait in `admin.php` for review.
5. Only a person can mark a report **Official**, set an alert status or send a notification.

The collector does not extract case counts and does not declare outbreaks.

## Where this differs from the original plan

| Original plan | This build | Why |
|---|---|---|
| Flutter | Web screens in an Android WebView | Flutter isn't available on the build machine, so Flutter code couldn't have been run. This version was tested and fits a Java and WebView workflow |
| Firebase Cloud Messaging | Background check every 15 minutes | Needs no Firebase project and still works with the app closed. Alerts can arrive up to about 15 minutes late, or later when Android is saving battery |
| OpenAI analysis | Keyword rules | No API key or running cost. The admin page checks serious reports |
| Automatic Facebook collection | Admin pastes the post by hand | Reading Pages you don't manage needs Meta's approval, and scraping breaks platform rules |
| Optional login | No accounts | Nothing needs one yet. Settings stay on the phone |

## Sources to add

- PIA (`pia.gov.ph`) blocks automated readers with a bot check.
- The Bohol Times `/feed/` URL returned a normal web page instead of a feed.
- The Provincial Health Office website showed no feed or dated announcements.

Add these through the admin page's manual form, or ask each office for a feed.

## Google Play

- **Signing:** the Build APK workflow also makes `BoholHealthWatch.aab`, signed with a private release key, once the secrets `RELEASE_KEYSTORE_BASE64` and `RELEASE_KEYSTORE_PASSWORD` exist. The key lives only on your computer (`release-key/` folder, never committed) and in those secrets. Keep Play App Signing on.
- **Upload:** use the `.aab` from the latest release. The `.apk` there stays the test build to install directly.
- **Store graphics:** `store/play-icon-512.png` and `store/play-feature-graphic-1024x500.png`.
- **Privacy policy URL:** https://github.com/Hanes22/BOHOL-HEALTH-WATCH/blob/main/PRIVACY.md
- **New personal developer accounts:** Google requires a closed test with at least 12 testers for 14 days before production.

## Before a public release

- Have the Provincial Health Office or a health professional review the Health Tips.
- Check the town positions in `web/app.html`. They are approximate, and the coastline is a sketch.
- Replace the placeholder app icon. Sign release builds with a private key, because `android/app/debug.keystore` is public.
- Add a review step for serious stories, or use the option 2 server.
