<?php

use Bitrix\Main\Loader;
use Bitrix\Main\UI\Extension;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

if (!Loader::includeModule('vibecodeconnector'))
{
	return [];
}

$result = [];

// Tab counters follow the setting of the web catalog vibecodeconnector.catalog, a feature flag
$catalogSettings = Extension::getConfig('vibecodeconnector.catalog')['settings'] ?? null;
if (is_array($catalogSettings) && array_key_exists('tabCounters', $catalogSettings))
{
	$result['tabCounters'] = $catalogSettings['tabCounters'] === true;
}

// App creation follows the settings of the web extension vibecodeconnector.app-creation,
// the source of truth for the web catalog: availability, embed or external link, URLs.
// Without them nothing is sent, and the app keeps creation through its external link.
$settings = Extension::getConfig('vibecodeconnector.app-creation')['settings'] ?? null;
if (is_array($settings) && array_key_exists('available', $settings))
{
	$result['appCreation'] = [
		'available' => $settings['available'] === true,
		'createInIframe' => ($settings['createInIframe'] ?? false) === true,
		'vibecodeUrl' => (string)($settings['vibecodeUrl'] ?? ''),
		'fallbackUrl' => (string)($settings['fallbackUrl'] ?? ''),
	];
}

return $result;
