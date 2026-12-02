<?php
declare(strict_types=1);

// Rule-based labels only. This never extracts case counts, never marks a report
// Official and never sets an alert. A person does those in the admin page.

const BHW_MUNICIPALITIES = [
    'Alburquerque', 'Alicia', 'Anda', 'Antequera', 'Baclayon', 'Balilihan', 'Batuan', 'Bien Unido', 'Bilar',
    'Buenavista', 'Calape', 'Candijay', 'Carmen', 'Catigbian', 'Clarin', 'Corella', 'Cortes', 'Dagohoy', 'Danao',
    'Dauis', 'Dimiao', 'Duero', 'Garcia Hernandez', 'Getafe', 'Guindulman', 'Inabanga', 'Jagna', 'Lila', 'Loay',
    'Loboc', 'Loon', 'Mabini', 'Maribojoc', 'Panglao', 'Pilar', 'Pres. Carlos P. Garcia', 'Sagbayan', 'San Isidro',
    'San Miguel', 'Sevilla', 'Sierra Bullones', 'Sikatuna', 'Tagbilaran City', 'Talibon', 'Trinidad', 'Tubigon',
    'Ubay', 'Valencia',
];

// News topics. Each story gets the topic with the most keyword matches; ties go to the topic listed first.
// Words are English plus common Cebuano and Tagalog terms used in Bohol news.
const BHW_TOPICS = [
    'weather' => '/\b(typhoons?|bagyo|tropical (storm|depression|cyclone)|storm signal|signal no\.?|pagasa|low pressure area|lpa|habagat|amihan|heavy rains?|rainfall|flood(s|ed|ing)?|baha|landslides?|earthquakes?|quakes?|tremors?|magnitude|phivolcs|tsunami|linog|drought|el ni[nñ]o|la ni[nñ]a|heat index|state of calamity|calamit\w*|disasters?|evacu\w*|ndrrmc|pdrrmo|mdrrmo|drrm\w*|fires?|blaze|bfp|firefighters?|sunog|sea travel|gale warning|weather)\b/iu',
    'crime' => '/\b(police|pnp|cops?|pulis|arrest\w*|dakp\w*|nadakpan|suspects?|robb\w*|holdup|hold-up|theft|thie(f|ves)|kawatan|stole|stolen|murder\w*|killed|kill(ing|s)?|patay|gipusil|shot|shooting|gunm[ae]n|stabb\w*|homicide|rape\w*|abus(e|ed)|drugs?|shabu|marijuana|buy-?bust|pdea|illegal|gambling|jueteng|jail\w*|prison\w*|bjmp|detain\w*|convict\w*|charged|charges|warrants?|wanted|crimes?|criminal\w*|scam\w*|fraud|estafa|carnap\w*|kidnap\w*|nbi|cidg|ambush\w*|firearms?|guns?|loose firearms|cybercrime|swindl\w*|graft|corruption|ombudsman|sandiganbayan|plunder|malversation|bribe\w*)\b/iu',
    'health' => '/\b(health\w*|dengue|aedes|lepto\w*|hiv|aids|rabies|vaccin\w*|bakuna|measles|tigdas|polio|influenza|flu|covid(-19)?|pneumonia|tuberculosis|tb|pertussis|hospitals?|ospital|clinics?|doctors?|nurses?|patients?|medic\w*|doh|philhealth|disease\w*|outbreak|diarrh?ea|cholera|typhoid|malaria|mpox|blood (drive|donation|letting)|nutrition|malnutrition|mental health|sakit|illness|infect\w*|cases?)\b/iu',
    'agriculture' => '/\b(farm\w*|agri\w*|rice|palay|bugas|corn|mais|crops?|harvest\w*|irrigation|nia|livestock|hogs?|pigs?|baboy|swine|asf|african swine fever|poultry|chickens?|manok|bird flu|avian|fisher\w*|fishing|isda|bfar|department of agriculture|da-?7|coconut|lubi|cacao|seaweeds?|vegetables?|fertili[sz]er\w*|mag-uuma|uma|cattle|carabao|kalabaw|food security|tilapia|aquaculture)\b/iu',
    'politics' => '/\b(elect\w*|comelec|candida\w*|campaign\w*|votes?|voting|voters?|polls?|ballots?|politic\w*|part(y|ies)|partylist|senators?|senate|congress\w*|representatives?|impeach\w*|bske|coc|certificates? of candidacy|proclaim\w*|recall|opposition|incumbent|re-?election|endorse\w*)\b/iu',
    'education' => '/\b(schools?|eskwelahan|tunghaan|students?|estudyante|teachers?|maestra|deped|ched|tesda|universit(y|ies)|colleges?|class(es)?|class suspensions?|learners?|enrol\w*|graduat\w*|scholar\w*|educat\w*|exams?|board exam\w*|campus\w*|pupils?|kindergarten|literacy|alternative learning)\b/iu',
    'business' => '/\b(business\w*|econom\w*|investors?|invest\w*|dti|prices?|presyo|markets?|merkado|trade|trading|jobs?|employment|unemploy\w*|workers?|wages?|salar(y|ies)|banks?|banking|loans?|msmes?|entrepreneur\w*|stores?|malls?|compan(y|ies)|firms?|revenue|tax\w*|bir|price freeze|fuel|gasoline|diesel|oil price\w*|inflation|exports?|imports?|industr\w*|startups?)\b/iu',
    'tourism' => '/\b(touris\w*|tourists?|turista|visitors?|travel\w*|resorts?|beach\w*|chocolate hills|tarsiers?|festival\w*|sandugo|fiesta|hotels?|airport|bohol-panglao international|loboc river|div(e|ing|ers?)|cruise\w*|dot|heritage|museums?|attractions?|ecotour\w*|geopark)\b/iu',
    'environment' => '/\b(environment\w*|denr|forest\w*|trees?|reforest\w*|mangroves?|marine|corals?|reefs?|wildlife|garbage|basura|waste|landfill|pollution|plastic\w*|clean-?up|quarr(y|ying|ies)|mining|climate|endangered|protected areas?|watershed|biodiversity|sanctuar\w*|turtles?|whale sharks?|dolphins?)\b/iu',
    'sports' => '/\b(sports?|athletes?|basketball|volleyball|football|futsal|boxing|boxers?|chess|tournaments?|palarong|palaro|cviraa|championships?|champions?|medals?|medalists?|marathon|fun run|olympi\w*|leagues?|mpbl|pba|uaap|ncaa|swimming|swimmers?|athletics|esports?|taekwondo|arnis)\b/iu',
    'government' => '/\b(provincial board|sangguniang?|ordinances?|resolutions?|governors?|gov\.|vice governor|mayors?|vice mayor|lgus?|capitol|provincial government|municipal government|city government|budget\w*|appropriat\w*|dilg|dswd|dpwh|dole|ayuda|assistance|subsid\w*|roads?|bridges?|infrastructure|water (supply|service|district)|electricity|boheco|ngcp|brownouts?|power (outage|interruption)|outages?|dict|philsys|national id|lto|permits?|barangay captains?|punong barangay|public service|executive order|programs?|projects?)\b/iu',
];
const BHW_TOPIC_WEIGHT = ['government' => 0.7, 'business' => 0.85, 'crime' => 1.1];

// A report with any of these words waits for admin review before it appears.
const BHW_SERIOUS = '/\b(outbreak|epidemic|deaths?|dies|died|dead|fatal\w*|namatay|patay|state of calamity|public health emergency|clusters?)\b/iu';

// Alerts need a public-health signal. A single incident such as one death is news, not an alert.
const BHW_ALERT = '/\b(tsunami warning|forced evacuation|(storm|wind) signal no\.? ?[2-5]|outbreaks?|epidemic|public health emergency|state of calamity|health (alert|advisory|warning)|code (white|blue|red)|clusters?|(surge|spike|rise|increase) in (\w+ ){0,3}cases|cases? (surge|surged|spike|spiked|rise|rising|rose|increase|increased))\b/iu';
const BHW_ALERT_STRONG = '/\b(tsunami warning|forced evacuation|outbreaks?|epidemic|public health emergency|state of calamity)\b/iu';
const BHW_GOOD = '/\b(free (medical|dental|check-?ups?|consultations?|vaccin\w*|medicines?|eye|surgery|screening)|medical mission|blood (drive|donation|letting)|cases? (drop|drops|dropped|fall|fell|falls|declin\w*|down|decreas\w*)|(drop|decline|decrease) in (\w+ ){0,3}cases|outbreak (is )?(lifted|over|ended)|recover(ed|y|ies)|discharged|new (hospital|health cent\w+|clinic|ambulance)s?|inaugurat\w*|upgraded?|wins?|awarded?|award|recogni[sz]ed|dengue-free|zero (cases|deaths)|no (new )?(cases|deaths)|milestone|donat(es|ed|ions?)|fully immuni[sz]ed)\b/iu';
const BHW_GOOD_OVERRIDES_SERIOUS = '/\b(zero deaths|no (new )?deaths|outbreak (is )?(lifted|over|ended))\b/iu';

function bhw_tone(string $text): ?string
{
    if (!preg_match(BHW_GOOD, $text)) {
        return null;
    }
    return bhw_is_serious($text) && !preg_match(BHW_GOOD_OVERRIDES_SERIOUS, $text) ? null : 'good';
}

/** Returns active, watch or null. News stays at watch. Only an official source can reach active. */
function bhw_alert_level(string $text, string $trust, string $scope): ?string
{
    // Alerts are for public health and disasters only. Other news never becomes an alert.
    if (!in_array(bhw_category($text), ['health', 'weather'], true)) {
        return null;
    }
    if ($scope === 'national' || bhw_tone($text) === 'good' || !preg_match(BHW_ALERT, $text)) {
        return null;
    }
    return $trust === 'official' && preg_match(BHW_ALERT_STRONG, $text) ? 'active' : 'watch';
}

/** The best-matching news topic, or "other" when no topic words appear. */
function bhw_category(string $text): string
{
    $best = 'other';
    $bestScore = 0.0;
    foreach (BHW_TOPICS as $topic => $re) {
        $n = preg_match_all($re, $text, $m);
        if (!$n) {
            continue;
        }
        // Count each different word once, so one word repeated many times doesn't decide the topic.
        $score = count(array_unique(array_map('mb_strtolower', $m[0]))) * (BHW_TOPIC_WEIGHT[$topic] ?? 1.0);
        if ($score > $bestScore) {
            $best = $topic;
            $bestScore = $score;
        }
    }
    return $best;
}

function bhw_municipalities(string $text): array
{
    $found = [];
    foreach (BHW_MUNICIPALITIES as $m) {
        // Town names are matched case-sensitively, so "loon" and "anda" in ordinary
        // words are ignored. The lookahead skips same-named places in other provinces.
        $name = $m === 'Tagbilaran City' ? 'Tagbilaran(?: City)?' : preg_quote($m, '/');
        if (preg_match('/(?<![\p{L}-])' . $name . '(?![\p{L}-])(?!,?\s*(?:Cebu|Leyte|Negros|Davao|Iloilo|Bulacan|Rizal|Laguna|Batangas|Pangasinan|Nueva|Spain)\b)(?! City\b(?<!Tagbilaran City))/u', $text)) {
            $found[] = $m;
        }
    }
    return $found;
}

function bhw_scope(string $text, array $towns): string
{
    if ($towns) {
        return 'municipal';
    }
    return preg_match('/\b(Bohol|Bol-anon|Boholano)\w*\b/iu', $text) ? 'province' : 'national';
}

function bhw_is_serious(string $text): bool
{
    return (bool) preg_match(BHW_SERIOUS, $text);
}

function bhw_excerpt(string $html, int $max = 240): string
{
    $text = html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $text = trim(preg_replace('/\s+/u', ' ', $text) ?? '');
    if (mb_strlen($text, 'UTF-8') <= $max) {
        return $text;
    }
    $cut = mb_substr($text, 0, $max, 'UTF-8');
    $space = mb_strrpos($cut, ' ', 0, 'UTF-8');
    return rtrim($space ? mb_substr($cut, 0, $space, 'UTF-8') : $cut, " ,.;:") . '…';
}
