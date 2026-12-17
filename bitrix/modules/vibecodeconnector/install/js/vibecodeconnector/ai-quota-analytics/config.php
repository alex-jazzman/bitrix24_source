<?php

use Bitrix\Main\Service\MicroService\Client;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/ai-quota-analytics.bundle.js',
    'rel' => [
		'main.core',
		'ui.analytics',
	],
    'skip_core' => false,
	'settings' => [
		'isCloud' => Client::getPortalType() === Client::TYPE_BITRIX24,
	],
];
