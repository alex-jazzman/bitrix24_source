<?php

use Bitrix\Main\Localization\Loc;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// This file runs on every page that loads the messenger textarea, and the manifest next to it is
// generated, so it conflicts in every branch that touches the data. A manifest that is missing,
// unparsable or incomplete must therefore cost the search, not the page: anything unexpected leaves
// the settings empty and the client degrades to the plain emoji panel on its own.
$readGeneratedAsset = static function (string $manifestPath): ?array {
	if (!file_exists($manifestPath))
	{
		return null;
	}

	try
	{
		$manifest = include $manifestPath;
	}
	catch (\Throwable)
	{
		return null;
	}

	if (!is_array($manifest) || !is_array($manifest['languages'] ?? null))
	{
		return null;
	}

	$portalLanguage = Loc::getCurrentLang();
	$language = isset($manifest['languages'][$portalLanguage]) ? $portalLanguage : 'en';
	// The language goes into the expected address next to the revision, so it is checked the same way.
	if (!preg_match('/^[a-z]{2}$/D', (string)$language))
	{
		return null;
	}

	$entry = $manifest['languages'][$language] ?? null;
	if (!is_array($entry) || !is_int($manifest['schemaVersion'] ?? null))
	{
		return null;
	}

	$asset = [
		'schemaVersion' => $manifest['schemaVersion'],
		'cldrVersion' => $manifest['cldrVersion'] ?? null,
		'catalogDigest' => $manifest['catalogDigest'] ?? null,
		'bitrixLanguage' => $language,
		'cldrLocale' => $entry['cldrLocale'] ?? null,
		'url' => $entry['url'] ?? null,
		'revision' => $entry['revision'] ?? null,
	];
	foreach (['cldrVersion', 'catalogDigest', 'cldrLocale', 'url', 'revision'] as $name)
	{
		if (!is_string($asset[$name]) || $asset[$name] === '')
		{
			return null;
		}
	}

	// The client fetches this address as it is given, so the generated manifest must name exactly the
	// versioned asset selected for this language: a prefix test would accept a traversal out of the
	// asset directory, which the browser normalises before the request. The revision is built into
	// that address, so it has to be the generator's sha256 digest and not a path of its own.
	if (!preg_match('/^[0-9a-f]{64}$/D', $asset['revision']))
	{
		return null;
	}

	$expectedUrl = '/bitrix/js/im/v2/lib/emoji-search-data/dist/emoji-search-data.'
		. $language . '.' . $asset['revision'] . '.json';
	if ($asset['url'] !== $expectedUrl)
	{
		return null;
	}

	return $asset;
};

$asset = $readGeneratedAsset(__DIR__ . '/availability-manifest.php');

return [
	'js' => 'dist/emoji-search.bundle.js',
	'rel' => [
		'main.core',
	],
	'skip_core' => false,
	'settings' => $asset === null ? [] : ['asset' => $asset],
];
