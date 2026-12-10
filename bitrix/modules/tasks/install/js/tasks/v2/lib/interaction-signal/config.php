<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

if (!\Bitrix\Main\Loader::includeModule('tasks'))
{
	return [];
}

return [
	'js' => './dist/interaction-signal.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'tasks.v2.const',
		'tasks.v2.lib.api-client',
		'tasks.v2.lib.id-utils',
	],
	'skip_core' => false,
	'settings' => [
		'rankingEnabled' => \Bitrix\Tasks\V2\Internal\Service\Ranking\RankingConfig::isEnabled(),
		'engagementThreshold' => \Bitrix\Tasks\V2\Internal\Service\Ranking\RankingConfig::getEngagementThresholdSeconds(),
	],
];
