<?php
// Used by .github/workflows/update-news.yml. Collects news and writes live/feed.json.
// data/seed.json is the human-edited source: figures, Official labels and alert status come only from there.
declare(strict_types=1);
if (PHP_SAPI !== 'cli') {
    exit("Run this from the command line.\n");
}
require_once dirname(__DIR__) . '/lib/facebook.php';

$root = dirname(__DIR__, 2);
if (!is_dir("$root/live")) {
    mkdir("$root/live");
}
$db = bhw_db();
bhw_install($db);
$seed = json_decode((string) file_get_contents("$root/data/seed.json"), true, 32, JSON_THROW_ON_ERROR);

foreach ($seed['items'] as $i) {
    $st = $db->prepare('SELECT seq, alert FROM reports WHERE slug = ?');
    $st->execute([$i['id']]);
    $old = $st->fetch();
    $seq = $old ? $old['seq'] : false;
    $values = [
        $i['title'], bhw_norm_title($i['title']), $i['summary'], json_encode($i['facts'], JSON_UNESCAPED_UNICODE), $i['date'],
        $i['category'], $i['trust'], $i['alert'], $i['alertNote'] ?? null, $i['highlightNote'] ?? null, $i['scope'],
        json_encode($i['municipalities'], JSON_UNESCAPED_UNICODE), $i['source']['name'], $i['source']['url'], $i['image'] ?? null, $i['tone'] ?? null,
    ];
    if ($seq) {
        $db->prepare('UPDATE reports SET title=?, title_norm=?, summary=?, facts=?, pub_date=?, category=?, trust=?, alert=?, alert_note=?,
            highlight_note=?, scope=?, municipalities=?, source_name=?, source_url=?, image_url=?, tone=? WHERE seq=?')->execute([...$values, $seq]);
        // A report that just became an alert counts as new, so phones are told.
        if (in_array($i['alert'], ['active', 'watch'], true) && $old['alert'] !== $i['alert']) {
            $db->prepare('UPDATE reports SET pub_seq = ?, notify = 1 WHERE seq = ?')->execute([bhw_next_pub_seq($db), $seq]);
        }
    } else {
        $hash = hash('sha256', strtolower(rtrim($i['source']['url'], '/')) . '#' . $i['id']);
        $db->prepare("INSERT INTO reports (title, title_norm, summary, facts, pub_date, category, trust, alert, alert_note, highlight_note, scope,
            municipalities, source_name, source_url, image_url, tone, slug, url_hash, state, pub_seq, serious, notify, origin, created_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'published',?,0,?,'seed',?)")
            ->execute([...$values, $i['id'], $hash, bhw_next_pub_seq($db), empty($i['notify']) ? 0 : 1, date('c')]);
    }
}

// The hand-checked seed report wins when a collected copy of the same article is already stored.
foreach ($seed['items'] as $i) {
    $bare = rtrim($i['source']['url'], '/');
    $db->prepare("DELETE FROM reports WHERE origin = 'feed' AND (source_url = ? OR source_url = ?)")->execute([$bare, $bare . '/']);
}

// Stories collected before the app covered all Bohol news carry old health-only labels.
// Re-sort every collected story with the current topics, so the app's filters stay consistent.
$topics = array_merge(array_keys(BHW_TOPICS), ['other']);
foreach ($db->query("SELECT seq, title, summary, category FROM reports WHERE origin <> 'seed'")->fetchAll() as $r) {
    $topic = bhw_category($r['title'] . ' ' . $r['summary']);
    if ($topic !== $r['category'] && (!in_array($r['category'], $topics, true) || $r['category'] === 'other')) {
        $db->prepare('UPDATE reports SET category = ? WHERE seq = ?')->execute([$topic, $r['seq']]);
    }
}

// Alerts saved before the app covered all news named health officials; the wording is now general.
$db->exec("UPDATE reports SET alert_note = 'From a news report. Officials have not confirmed this here.'
    WHERE alert_note = 'From a news report. Health officials have not confirmed this here.'");

$ok = 0;
$anySourceOk = false;
// BHW_ONLY=facebook checks the Facebook Page alone. The workflow does this between full rounds,
// so Page posts reach the app within minutes while the news sites are read less often.
$tried = getenv('BHW_ONLY') === 'facebook' ? [] : bhw_config()['feeds'];
foreach ($tried as $feed) {
    $xml = bhw_fetch($feed['url']);
    $items = $xml === null ? [] : bhw_parse_feed($xml);
    if (!$items) {
        echo "FAILED {$feed['name']}: no items\n";
        continue;
    }
    $ok++;
    $anySourceOk = true;
    $tally = [];
    foreach ($items as $it) {
        $r = bhw_ingest($db, $it, $feed['name'], $feed);
        $tally[$r] = ($tally[$r] ?? 0) + 1;
    }
    echo "{$feed['name']}: ", json_encode($tally), "\n";
}
// Facebook Page posts, using a Page access token stored as the GitHub Actions secret FB_ACCESS_TOKEN.
// Never put a real token in this public file.
// Tokens never contain spaces, so line breaks picked up when the token was copied are removed.
$fbToken = trim(preg_replace('/\s+/', '', (string) getenv('FB_ACCESS_TOKEN')) ?? '', '"\'');
$facebookDebug = [];
foreach (bhw_config()['facebook_pages'] ?? [] as $page) {
    if ($fbToken === '') {
        $facebookDebug[] = ['page' => $page['name'], 'status' => 'missing_token',
            'error' => 'GitHub Actions secret FB_ACCESS_TOKEN is empty.'];
        echo "SKIPPED Facebook {$page['name']}: FB_ACCESS_TOKEN is empty\n";
        continue;
    }
    // Facebook tokens are letters and digits starting with EAA. Describe the saved value without revealing it.
    if (!preg_match('/^EAA[A-Za-z0-9]{20,}$/', $fbToken)) {
        $facebookDebug[] = ['page' => $page['name'], 'status' => 'error', 'http_status' => 0,
            'error' => sprintf('FB_ACCESS_TOKEN does not look like a Facebook token: %d characters, %s with EAA, %s other symbols. Paste the token again.',
                strlen($fbToken), str_starts_with($fbToken, 'EAA') ? 'starts' : 'does not start',
                preg_match('/[^A-Za-z0-9]/', $fbToken) ? 'contains' : 'no')];
        echo "FAILED Facebook {$page['name']}: the saved token is not a Facebook token\n";
        continue;
    }
    [$debug, $fbOk] = bhw_sync_facebook_page($db, $page, $fbToken);
    $facebookDebug[] = $debug;
    if ($fbOk) {
        $anySourceOk = true;
        echo "Facebook {$page['name']}: ", json_encode($debug['results']), "\n";
    } else {
        echo "FAILED Facebook {$page['name']}: HTTP {$debug['http_status']}. {$debug['error']}\n";
    }
}
if ($ok > 0) {
    bhw_meta_set($db, 'last_collect', date('Y-m-d'));
}

/** A watch with no follow-up ends by itself. An active alert stays until a person ends it. */
function bhw_expire_alert(array $r): array
{
    $days = $r['origin'] === 'feed' ? 14 : 30;
    if ($r['alert'] === 'watch' && strtotime($r['pub_date']) < strtotime("-$days days")) {
        $r['alert'] = 'ended';
        $r['alert_note'] = "No update for $days days.";
    }
    if ($r['alert'] === 'active' && $r['origin'] === 'feed' && strtotime($r['pub_date']) < strtotime('-30 days')) {
        $r['alert'] = 'unknown';
        $r['alert_note'] = 'No update for 30 days, so check whether this still applies.';
    }
    return $r;
}

// Google Play's News policy wants content less than three months old, so the feed keeps 90 days.
$since = date('Y-m-d', strtotime('-90 days'));
$stmt = $db->prepare("SELECT * FROM reports WHERE state = 'published' AND pub_date >= ? ORDER BY pub_date DESC, pub_seq DESC LIMIT 200");
$stmt->execute([$since]);
$rows = $stmt->fetchAll();
$max = (int) $db->query("SELECT COALESCE(MAX(pub_seq), 0) FROM reports WHERE state = 'published'")->fetchColumn();
$json = json_encode([
    'generated' => bhw_meta_get($db, 'last_collect') ?? $seed['generated'],
    'collector' => ['facebook' => $facebookDebug],
    'max_seq' => $max,
    'metrics' => $seed['metrics'] ?? null,
    'items' => array_map('bhw_row_to_item', array_map('bhw_expire_alert', $rows)),
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
file_put_contents("$root/live/feed.json", $json . "\n");
echo 'Wrote ', count($rows), " reports. $ok of ", count($tried), " feeds worked.\n";
// A red run in the Actions tab means every source failed, while the last good feed stays online.
exit($anySourceOk ? 0 : 1);
