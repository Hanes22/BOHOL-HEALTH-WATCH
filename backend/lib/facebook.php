<?php
// Mirrors a Facebook Page into the feed: new posts are added, edited posts are updated and
// posts deleted from the Page are removed. Uses a Page access token, never scraping.
declare(strict_types=1);
require_once __DIR__ . '/collector.php';

// BHW_FB_GRAPH can point at a local test server; the default is the real Graph API.
define('BHW_FB_GRAPH', getenv('BHW_FB_GRAPH') ?: 'https://graph.facebook.com/v26.0/');
const BHW_FB_LIMIT = 25;
const BHW_FB_FIELDS = 'message,created_time,permalink_url,full_picture,'
    . 'attachments{type,media_type,media,title,description,url,unshimmed_url,target{url},subattachments.limit(20){media,type}}';

/** Facebook photo links are long signed URLs, so they get their own check instead of bhw_clean_image(). */
function bhw_fb_clean_image(string $url): ?string
{
    $url = trim($url);
    return preg_match('#^https://[^\s"\'<>]+$#i', $url) && strlen($url) <= 2000 ? $url : null;
}

/** Every photo of an album post, otherwise the post's own picture. At most 10. */
function bhw_fb_images(array $post): array
{
    $urls = [];
    foreach ($post['attachments']['data'] ?? [] as $att) {
        foreach ($att['subattachments']['data'] ?? [] as $sub) {
            $urls[] = (string) ($sub['media']['image']['src'] ?? '');
        }
        if (!array_filter($urls)) {
            $urls[] = (string) ($att['media']['image']['src'] ?? '');
        }
    }
    if (!array_filter($urls)) {
        $urls[] = (string) ($post['full_picture'] ?? '');
    }
    $clean = [];
    foreach ($urls as $u) {
        $c = bhw_fb_clean_image($u);
        if ($c !== null && !in_array($c, $clean, true)) {
            $clean[] = $c;
        }
    }
    return array_slice($clean, 0, 10);
}

/** The post text with its line breaks kept, so the app can show it as written. */
function bhw_fb_text(array $post): string
{
    $text = str_replace(["\r\n", "\r"], "\n", (string) ($post['message'] ?? ''));
    $text = trim(preg_replace("/[ \t]+\n/u", "\n", preg_replace("/\n{3,}/u", "\n\n", $text) ?? $text) ?? $text);
    return mb_substr($text, 0, 5000, 'UTF-8');
}

function bhw_fb_title(string $text, array $post, string $pageName, int $photos): string
{
    foreach (explode("\n", $text) as $line) {
        if (trim($line) !== '') {
            return bhw_excerpt($line, 110);
        }
    }
    $att = $post['attachments']['data'][0] ?? [];
    $type = (string) ($att['type'] ?? '');
    if (in_array($type, ['share', 'link'], true) && trim((string) ($att['title'] ?? '')) !== '') {
        return bhw_excerpt((string) $att['title'], 110);
    }
    if (str_contains($type, 'video') || ($att['media_type'] ?? '') === 'video') {
        return "$pageName shared a video";
    }
    if ($photos > 1) {
        return "$pageName shared $photos photos";
    }
    return $photos === 1 ? "$pageName shared a photo" : "$pageName shared a post";
}

/** The part of a link that names the picture, without the signature that changes between reads. */
function bhw_fb_image_key(string $url): string
{
    return (string) parse_url($url, PHP_URL_HOST) . (string) parse_url($url, PHP_URL_PATH);
}

/** Facebook photo links stop working after their "oe" time. Seconds left, or null when not given. */
function bhw_fb_image_life(string $url): ?int
{
    parse_str((string) parse_url($url, PHP_URL_QUERY), $q);
    return isset($q['oe']) && ctype_xdigit((string) $q['oe']) ? hexdec((string) $q['oe']) - time() : null;
}

/** True when the stored links show the same photos and none of them expires within a day. */
function bhw_fb_same_images(array $old, array $new): bool
{
    if (count($old) !== count($new)) {
        return false;
    }
    foreach ($old as $i => $url) {
        $life = bhw_fb_image_life((string) $url);
        if (bhw_fb_image_key((string) $url) !== bhw_fb_image_key((string) $new[$i]) || ($life !== null && $life < 86400)) {
            return false;
        }
    }
    return true;
}

/**
 * Where a shared post came from: a news site's link, or another Facebook post.
 * Returns ['name' => ..., 'url' => ...] or null for the Page's own posts and photos.
 */
function bhw_fb_credit(array $post, array $page): ?array
{
    foreach ($post['attachments']['data'] ?? [] as $att) {
        $url = (string) ($att['unshimmed_url'] ?? $att['url'] ?? $att['target']['url'] ?? '');
        // Facebook wraps outside links as l.facebook.com/l.php?u=...
        if (preg_match('#^https?://l[m]?\.facebook\.com/l\.php#i', $url)) {
            parse_str((string) parse_url($url, PHP_URL_QUERY), $q);
            $url = (string) ($q['u'] ?? '');
        }
        if (!bhw_is_http_url($url)) {
            continue;
        }
        $host = strtolower(preg_replace('/^(www|m|web)\./', '', (string) parse_url($url, PHP_URL_HOST)) ?? '');
        $type = (string) ($att['type'] ?? '');
        if (in_array($host, ['facebook.com', 'fb.watch', 'fb.com'], true)) {
            // The Page's own photos and videos link back to the Page; only a share of someone else's post counts.
            $own = false;
            foreach (array_merge([(string) $page['id']], $page['other_ids'] ?? []) as $id) {
                $own = $own || str_contains($url, (string) $id);
            }
            if (!$own && in_array($type, ['share', 'native_templates', 'profile_media'], true) || (!$own && preg_match('#/(posts|permalink|videos|reel)/#', $url))) {
                return ['name' => 'the original Facebook post', 'url' => $url];
            }
            continue;
        }
        return ['name' => $host, 'url' => $url];
    }
    return null;
}

/** Stores or updates one post. Returns new, updated, unchanged, empty or invalid. */
function bhw_fb_store(PDO $db, array $post, array $page): string
{
    $url = (string) ($post['permalink_url'] ?? '');
    if (!bhw_is_http_url($url)) {
        return 'invalid';
    }
    $images = bhw_fb_images($post);
    $text = bhw_fb_text($post);
    if ($text === '') {
        $text = trim((string) ($post['attachments']['data'][0]['description'] ?? ''));
    }
    if ($text === '' && !$images) {
        return 'empty';
    }
    $title = bhw_fb_title($text, $post, $page['name'], count($images));
    $summary = $text !== '' ? $text : $title;
    $plain = $title . ' ' . $summary;
    $towns = bhw_municipalities($plain);
    // The Page reports on Bohol, so a post that names no town is about all of Bohol.
    $scope = $towns ? 'municipal' : 'province';
    $trust = ($page['trust'] ?? 'news') === 'official' ? 'official' : 'news';
    $category = bhw_category($plain);
    $alert = bhw_alert_level($plain, $trust, $scope);
    $alertNote = $alert === null ? null : ($trust === 'official' ? 'Reported by an official source.' : 'From a news report. Officials have not confirmed this here.');
    $ts = strtotime((string) ($post['created_time'] ?? '')) ?: time();
    $hash = hash('sha256', strtolower(rtrim($url, '/')));
    $bare = rtrim($url, '/');
    $credit = bhw_fb_credit($post, $page);
    $creditJson = $credit ? json_encode($credit, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) : null;
    $fields = [
        'title' => mb_substr($title, 0, 400, 'UTF-8'), 'title_norm' => mb_substr(bhw_norm_title($title), 0, 400, 'UTF-8'),
        'summary' => $summary, 'category' => $category, 'alert' => $alert, 'alert_note' => $alertNote, 'scope' => $scope,
        'municipalities' => json_encode($towns, JSON_UNESCAPED_UNICODE), 'tone' => bhw_tone($plain),
        'serious' => bhw_is_serious($plain) ? 1 : 0, 'pub_date' => date('Y-m-d', $ts), 'pub_time' => date('c', $ts),
    ];

    $st = $db->prepare('SELECT * FROM reports WHERE url_hash = ? OR source_url = ? OR source_url = ?');
    $st->execute([$hash, $bare, $bare . '/']);
    $old = $st->fetch();
    if ($old) {
        $oldImages = json_decode((string) ($old['images'] ?? ''), true) ?: (!empty($old['image_url']) ? [$old['image_url']] : []);
        $edited = $old['title'] !== $fields['title'] || $old['summary'] !== $fields['summary'];
        $imagesChanged = !bhw_fb_same_images($oldImages, $images);
        $set = ['origin' => 'facebook', 'pub_time' => $fields['pub_time'], 'credit' => $creditJson];
        if ($edited) {
            $set = $fields + $set;
        }
        if ($imagesChanged) {
            $set['image_url'] = $images[0] ?? null;
            $set['images'] = $images ? json_encode($images, JSON_UNESCAPED_SLASHES) : null;
        }
        $cols = implode(', ', array_map(static fn ($c) => "$c = ?", array_keys($set)));
        $db->prepare("UPDATE reports SET $cols WHERE seq = ?")->execute([...array_values($set), $old['seq']]);
        if ($edited) {
            return 'updated';
        }
        // A refreshed photo link alone is not news: report it only when the photos themselves changed.
        $sameKeys = array_map('bhw_fb_image_key', $oldImages) === array_map('bhw_fb_image_key', $images);
        return $imagesChanged && !$sameKeys ? 'updated' : ($imagesChanged ? 'refreshed_photos' : 'unchanged');
    }

    $db->prepare('INSERT INTO reports (slug, title, title_norm, summary, facts, pub_date, pub_time, category, trust, alert, alert_note, scope,
        municipalities, source_name, source_url, url_hash, state, pub_seq, image_url, images, tone, serious, notify, origin, created_at, credit)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')->execute([
        bhw_slug($title, $hash), $fields['title'], $fields['title_norm'], $summary, '[]', $fields['pub_date'], $fields['pub_time'],
        $category, $trust, $alert, $alertNote, $scope, $fields['municipalities'], $page['name'], $url, $hash, 'published',
        bhw_next_pub_seq($db), $images[0] ?? null, $images ? json_encode($images, JSON_UNESCAPED_SLASHES) : null,
        $fields['tone'], $fields['serious'], 1, 'facebook', date('c'), $creditJson,
    ]);
    return 'new';
}

/**
 * Removes stored posts of this Page that are newer than the oldest post just read but no longer on the Page,
 * which means they were deleted there. Older posts are left alone because they were not part of this read.
 */
function bhw_fb_remove_missing(PDO $db, array $page, array $seenHashes, int $oldest): int
{
    $st = $db->prepare("SELECT seq, url_hash, pub_date, pub_time FROM reports
        WHERE source_name = ? AND (origin = 'facebook' OR source_url LIKE '%facebook.com/%')");
    $st->execute([$page['name']]);
    $removed = 0;
    foreach ($st->fetchAll() as $r) {
        if (in_array($r['url_hash'], $seenHashes, true)) {
            continue;
        }
        $inWindow = !empty($r['pub_time']) ? strtotime((string) $r['pub_time']) > $oldest : $r['pub_date'] > date('Y-m-d', $oldest);
        if ($inWindow) {
            $db->prepare('DELETE FROM reports WHERE seq = ?')->execute([$r['seq']]);
            $removed++;
        }
    }
    return $removed;
}

/** Reads the newest posts of one Page and syncs them. Returns [diagnostics for the feed, whether the read worked]. */
function bhw_sync_facebook_page(PDO $db, array $page, string $token): array
{
    $query = http_build_query(['fields' => BHW_FB_FIELDS, 'limit' => BHW_FB_LIMIT, 'access_token' => $token]);
    $httpStatus = 0;
    $body = bhw_fetch(BHW_FB_GRAPH . rawurlencode((string) $page['id']) . '/posts?' . $query, $httpStatus, true);
    $json = $body === null ? null : json_decode($body, true);
    if (!is_array($json) || !isset($json['data']) || !is_array($json['data'])) {
        $graphError = is_array($json) && is_array($json['error'] ?? null) ? $json['error'] : [];
        $err = str_replace($token, '[redacted]', (string) ($graphError['message'] ?? 'No answer from Facebook.'));
        $code = isset($graphError['code']) ? 'Graph error ' . (int) $graphError['code'] . '. ' : '';
        return [['page' => $page['name'], 'status' => 'error', 'http_status' => $httpStatus, 'error' => trim($code . $err)], false];
    }
    $tally = [];
    $seen = [];
    $oldest = null;
    $complete = true;
    // Oldest first, so newer posts get higher numbers and phones notify in the order they were posted.
    foreach (array_reverse($json['data']) as $post) {
        $r = bhw_fb_store($db, $post, $page);
        $tally[$r] = ($tally[$r] ?? 0) + 1;
        $url = (string) ($post['permalink_url'] ?? '');
        if ($url === '') {
            $complete = false;
        }
        $seen[] = hash('sha256', strtolower(rtrim($url, '/')));
        $ts = strtotime((string) ($post['created_time'] ?? ''));
        if ($ts && ($oldest === null || $ts < $oldest)) {
            $oldest = $ts;
        }
    }
    // Only remove posts when every post read could be matched, so a partial answer never deletes anything.
    if ($complete && $oldest !== null) {
        $gone = bhw_fb_remove_missing($db, $page, $seen, $oldest);
        if ($gone) {
            $tally['removed'] = $gone;
        }
    }
    unset($tally['refreshed_photos']);
    ksort($tally);
    return [['page' => $page['name'], 'status' => 'ok', 'posts_checked' => count($json['data']), 'results' => $tally], true];
}
