<?php
/**
 * Per-news Open Graph tags for social networks.
 *
 * Facebook, WhatsApp, X, LinkedIn, Telegram... read the HTML of a shared link
 * without running JavaScript, so they only ever saw the generic tags in
 * index.html. .htaccess routes /news/<uuid> here; this script returns the very
 * same index.html with that news item's title, summary and image in <head>.
 * Visitors get the normal site (React takes over as usual).
 *
 * Needs: PHP 7.4+ with curl or allow_url_fopen (standard on Hostinger).
 * Settings: share/config.php (generated at build time by vite.config.ts).
 */

declare(strict_types=1);

const SHARE_CACHE_SECONDS = 300;
const SHARE_HTTP_TIMEOUT = 3;

$indexHtml = @file_get_contents(dirname(__DIR__) . '/index.html');
if ($indexHtml === false) {
    http_response_code(500);
    exit('index.html not found');
}

header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: no-cache');

$config = @include __DIR__ . '/config.php';
$id = isset($_GET['id']) ? (string) $_GET['id'] : '';

if (!is_array($config) || !preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $id)) {
    echo $indexHtml;
    exit;
}

$article = share_fetch_article($config, strtolower($id));
if ($article === null) {
    // Unknown, unpublished or scheduled news: keep the generic tags.
    echo $indexHtml;
    exit;
}

echo share_inject_tags($indexHtml, $article, rtrim((string) $config['SITE_URL'], '/'), strtolower($id));
exit;

/** Published article from Supabase (public data only), with a small file cache. */
function share_fetch_article(array $config, string $id): ?array
{
    $cacheFile = rtrim(sys_get_temp_dir(), '/\\') . '/raydan-og-' . $id . '.json';
    if (is_file($cacheFile) && (time() - (int) @filemtime($cacheFile)) < SHARE_CACHE_SECONDS) {
        $cached = json_decode((string) @file_get_contents($cacheFile), true);
        if (is_array($cached)) {
            return $cached['article'] ?? null;
        }
    }

    $base = rtrim((string) ($config['SUPABASE_URL'] ?? ''), '/');
    $key = (string) ($config['SUPABASE_ANON_KEY'] ?? '');
    if ($base === '' || $key === '') {
        return null;
    }

    $url = $base . '/rest/v1/articles?select=id,title_ar,excerpt_ar,content_ar,featured_image,published_at'
        . '&is_published=eq.true&id=eq.' . rawurlencode($id) . '&limit=1';
    $headers = ['apikey: ' . $key, 'Authorization: Bearer ' . $key, 'Accept: application/json'];

    $body = false;
    $status = 0;
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_CONNECTTIMEOUT => SHARE_HTTP_TIMEOUT,
            CURLOPT_TIMEOUT => SHARE_HTTP_TIMEOUT,
        ]);
        $body = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
    } else {
        $context = stream_context_create(['http' => [
            'method' => 'GET',
            'header' => implode("\r\n", $headers),
            'timeout' => SHARE_HTTP_TIMEOUT,
            'ignore_errors' => true,
        ]]);
        $body = @file_get_contents($url, false, $context);
        if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $m)) {
            $status = (int) $m[1];
        }
    }

    if ($body === false || $status !== 200) {
        return null; // do not cache failures
    }

    $rows = json_decode((string) $body, true);
    $article = (is_array($rows) && isset($rows[0]) && is_array($rows[0])) ? $rows[0] : null;
    @file_put_contents($cacheFile, json_encode(['article' => $article]), LOCK_EX);
    return $article;
}

function share_text(string $value, int $max): string
{
    $value = preg_replace('~https?://\S+~u', '', $value) ?? $value;
    $value = trim(preg_replace('/\s+/u', ' ', $value) ?? $value);
    if (mb_strlen($value, 'UTF-8') > $max) {
        $value = rtrim(mb_substr($value, 0, $max - 1, 'UTF-8')) . '…';
    }
    return $value;
}

function share_attr(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

function share_inject_tags(string $html, array $article, string $siteUrl, string $id): string
{
    $title = share_text((string) ($article['title_ar'] ?? ''), 150);
    $summarySource = (string) ($article['excerpt_ar'] ?? '');
    if (trim($summarySource) === '') {
        $summarySource = (string) ($article['content_ar'] ?? '');
    }
    $description = share_text($summarySource, 200);
    $pageUrl = $siteUrl . '/news/' . $id;

    $image = (string) ($article['featured_image'] ?? '');
    $hasOwnImage = (bool) preg_match('~^https?://~i', $image);
    if (!$hasOwnImage) {
        $image = $siteUrl . '/og-default.jpg';
    }

    // Remove the generic tags, then add this article's tags.
    $html = preg_replace('~\s*<meta\s+(?:property|name)="(?:og:[a-z:_]+|twitter:[a-z:_]+|description|article:[a-z:_]+)"[^>]*>~i', '', $html) ?? $html;
    $html = preg_replace('~\s*<link\s+rel="canonical"[^>]*>~i', '', $html) ?? $html;
    $html = preg_replace('~<title>.*?</title>~is', '<title>' . share_attr($title . ' | منتدى ريدان') . '</title>', $html, 1) ?? $html;

    $tags = [
        '<meta name="description" content="' . share_attr($description) . '" />',
        '<link rel="canonical" href="' . share_attr($pageUrl) . '" />',
        '<meta property="og:type" content="article" />',
        '<meta property="og:site_name" content="منتدى ريدان | Raydan Forum" />',
        '<meta property="og:locale" content="ar_AR" />',
        '<meta property="og:title" content="' . share_attr($title) . '" />',
        '<meta property="og:description" content="' . share_attr($description) . '" />',
        '<meta property="og:url" content="' . share_attr($pageUrl) . '" />',
        '<meta property="og:image" content="' . share_attr($image) . '" />',
        '<meta property="og:image:alt" content="' . share_attr($title) . '" />',
        '<meta name="twitter:card" content="summary_large_image" />',
        '<meta name="twitter:title" content="' . share_attr($title) . '" />',
        '<meta name="twitter:description" content="' . share_attr($description) . '" />',
        '<meta name="twitter:image" content="' . share_attr($image) . '" />',
    ];
    if (!$hasOwnImage) {
        $tags[] = '<meta property="og:image:width" content="1200" />';
        $tags[] = '<meta property="og:image:height" content="630" />';
    }
    if (!empty($article['published_at'])) {
        $tags[] = '<meta property="article:published_time" content="' . share_attr((string) $article['published_at']) . '" />';
    }

    $block = "\n    <!-- Share tags for this news item (share/news.php) -->\n    " . implode("\n    ", $tags) . "\n";
    $pos = stripos($html, '</head>');
    return $pos === false ? $html : substr_replace($html, $block . '</head>', $pos, strlen('</head>'));
}
