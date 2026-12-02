<?php
// php tests/run.php  (uses a throwaway SQLite database)
declare(strict_types=1);
$dir = sys_get_temp_dir() . '/bhw-test-' . getmypid();
mkdir($dir);
$cfg = "$dir/config.php";
file_put_contents($cfg, "<?php return ['dsn'=>'sqlite:$dir/t.sqlite','admin_password_hash'=>'','feeds'=>[]];");
putenv("BHW_CONFIG=$cfg");
require dirname(__DIR__) . '/lib/collector.php';

$fails = 0;
function check(string $name, $got, $want): void
{
    global $fails;
    if ($got === $want) {
        echo "ok   $name\n";
    } else {
        $fails++;
        echo "FAIL $name: got ", json_encode($got), ' want ', json_encode($want), "\n";
    }
}

check('Tagbilaran alone', bhw_municipalities('Rally in Tagbilaran today'), ['Tagbilaran City']);
check('Tagbilaran City', bhw_municipalities('Rally in Tagbilaran City today'), ['Tagbilaran City']);
check('Carmen, Cebu ignored', bhw_municipalities('Meeting in Carmen, Cebu'), []);
check('Danao City ignored', bhw_municipalities('Danao City hospital'), []);
check('Carmen, Bohol found', bhw_municipalities('Meeting in Carmen, Bohol'), ['Carmen']);
check('lowercase words ignored', bhw_municipalities('the anda loon lila ubay'), []);
check('two towns', bhw_municipalities('Ubay and Talibon cases'), ['Talibon', 'Ubay']);
check('crime topic', bhw_category('Police arrest 3 drug suspects in Tagbilaran buy-bust'), 'crime');
check('no topic words', bhw_category('test 3'), 'other');
check('health topic', bhw_category('Dengue cases rise'), 'health');
check('outbreak is serious', bhw_is_serious('Measles outbreak in town'), true);
check('routine is not serious', bhw_is_serious('Vaccination opens on Monday'), false);
check('excerpt strips tags', bhw_excerpt('<p>Hello <b>there</b> &amp; you</p>'), 'Hello there & you');

check('single death is not an alert', bhw_alert_level('Girl dies after snakebite in Inabanga', 'news', 'municipal'), null);
check('news outbreak is only watch', bhw_alert_level('Measles outbreak in Ubay', 'news', 'municipal'), 'watch');
check('official outbreak is active', bhw_alert_level('Province declares measles outbreak', 'official', 'province'), 'active');
check('rise in cases is watch', bhw_alert_level('Rise in dengue cases in Talibon', 'news', 'municipal'), 'watch');
check('lifted outbreak is not an alert', bhw_alert_level('Dengue outbreak lifted in Bohol', 'official', 'province'), null);
check('elsewhere is not an alert', bhw_alert_level('Measles outbreak abroad', 'news', 'national'), null);
check('free checkups are good news', bhw_tone('Free medical mission for seniors in Jagna'), 'good');
check('falling cases are good news', bhw_tone('Dengue cases drop in Bohol'), 'good');
check('recovery with deaths is not good', bhw_tone('Two dead, three recovered after food poisoning'), null);
check('zero deaths is good', bhw_tone('Zero deaths recorded as outbreak ends'), 'good');
check('agriculture topic', bhw_category('Farmers in Ubay get new irrigation pumps from NIA'), 'agriculture');
check('only health and disasters become alerts', bhw_alert_level('Police declare crime outbreak in town', 'news', 'province'), null);
check('logo image rejected', bhw_clean_image('https://x.com/logo.png'), null);
check('http image rejected', bhw_clean_image('http://x.com/a.jpg'), null);
check('https image kept', bhw_clean_image('https://x.com/a.jpg'), 'https://x.com/a.jpg');
check('img tag read', bhw_first_img('<p><img class="a" src="https://x.com/b.jpg"></p>'), 'https://x.com/b.jpg');

$db = bhw_db();
bhw_install($db);
$items = bhw_parse_feed((string) file_get_contents(__DIR__ . '/fixtures/rss.xml'));
check('rss items parsed', count($items), 9);
check('entity not expanded', strpos(json_encode($items), 'root:') === false, true);
$res = array_map(fn ($i) => bhw_ingest($db, $i, 'Fixture'), $items);
check('ingest outcomes', $res, [
    'stored_pending', 'stored_published', 'stored_published', 'stored_published', 'duplicate', 'duplicate', 'stored_published', 'invalid', 'stored_published',
]);
$atom = bhw_parse_feed((string) file_get_contents(__DIR__ . '/fixtures/atom.xml'));
check('atom parsed', $atom[0]['url'] ?? '', 'https://example.com/atom1');
check('atom stored', bhw_ingest($db, $atom[0], 'Fixture'), 'stored_published');
check('html page rejected as feed', bhw_parse_feed('<html><body><p>Not a feed'), []);

$db->prepare("INSERT INTO reports (slug,title,title_norm,summary,facts,pub_date,category,scope,municipalities,source_name,source_url,url_hash,state,created_at) VALUES ('s','Seed wording','seed wording','x','[]','2026-11-01','dengue','province','[]','S','https://example.com/seeded/','h1','published','now')")->execute();
check('same article under another title is a duplicate', bhw_ingest($db, ['title' => 'Dengue story with the original headline', 'url' => 'https://example.com/seeded', 'html' => 'x', 'date' => '2026-11-01'], 'Fixture'), 'duplicate');
$row = $db->query("SELECT * FROM reports WHERE source_url='https://example.com/a'")->fetch();
check('serious stays pending', $row['state'], 'pending');
check('serious town', json_decode($row['municipalities'], true), ['Inabanga']);
check('feed never self-marks official', (int) $db->query("SELECT COUNT(*) FROM reports WHERE trust='official'")->fetchColumn(), 0);
check('feed never sets alerts', (int) $db->query('SELECT COUNT(*) FROM reports WHERE alert IS NOT NULL')->fetchColumn(), 0);
check('feed never notifies by itself', (int) $db->query('SELECT COUNT(*) FROM reports WHERE notify <> 0')->fetchColumn(), 0);
$cebu = $db->query("SELECT scope, municipalities FROM reports WHERE source_url='https://example.com/f'")->fetch();
// A Bohol paper's story counts as Bohol news, but Cebu's towns are not tagged as Bohol towns.
check('Cebu story not tagged Bohol', [$cebu['scope'], $cebu['municipalities']], ['province', '[]']);
$g = $db->query("SELECT scope, summary FROM reports WHERE source_url='https://example.com/g'")->fetch();
check('province scope', $g['scope'], 'province');

array_map('unlink', glob("$dir/*"));
rmdir($dir);
echo $fails ? "$fails FAILED\n" : "All passed\n";
exit($fails ? 1 : 0);
