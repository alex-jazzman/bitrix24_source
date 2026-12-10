<?php

use Bitrix\Im\V2\Message\Scheduled\ScheduledMessageService;
use Bitrix\Main\Loader;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

// without the module the bounds stay unset and the extension falls back to its own defaults
$sendWindow = Loader::includeModule('im')
	? [
		'minDelaySeconds' => ScheduledMessageService::MIN_DELAY_SECONDS,
		'maxDelaySeconds' => ScheduledMessageService::MAX_DELAY_SECONDS,
	]
	: [];

return [
    'js' => './dist/scheduled-message.bundle.js',
    'css' => './dist/scheduled-message.bundle.css',
    'rel' => [
		'im.v2.application.core',
		'im.v2.const',
		'im.v2.lib.feature',
		'im.v2.lib.permission',
		'main.core',
		'main.date',
	],
	'settings' => $sendWindow,
    'skip_core' => false,
];
