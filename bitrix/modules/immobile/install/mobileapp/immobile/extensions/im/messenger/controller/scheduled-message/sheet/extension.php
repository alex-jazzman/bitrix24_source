<?php

use Bitrix\Im\V2\Message\Scheduled\ScheduledMessageService;
use Bitrix\Main\Loader;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// without the module the bounds stay unset and the extension falls back to its own defaults
return Loader::includeModule('im')
	? [
		'minDelaySeconds' => ScheduledMessageService::MIN_DELAY_SECONDS,
		'maxDelaySeconds' => ScheduledMessageService::MAX_DELAY_SECONDS,
	]
	: [];
