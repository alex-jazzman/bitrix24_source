<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// The designer includes every description in one loop, so a fatal here empties the whole catalog;
// booking and bizproc arrive in independent updates.
if (
	!class_exists(\Bitrix\Bizproc\Activity\ActivityDescription::class)
	|| !method_exists(\Bitrix\Bizproc\Activity\ActivityDescription::class, 'setNodeActionSettings')
	|| !method_exists(\Bitrix\Bizproc\Activity\ActivityDescription::class, 'setReturn')
	|| !enum_exists(\Bitrix\Bizproc\Activity\Enum\ActivityType::class)
	|| \Bitrix\Bizproc\Activity\Enum\ActivityType::tryFrom('node_action') === null
	|| !enum_exists(\Bitrix\Bizproc\Activity\Enum\ActivityGroup::class)
	|| \Bitrix\Bizproc\Activity\Enum\ActivityGroup::tryFrom('booking') === null
	|| !enum_exists(\Bitrix\Bizproc\Activity\Enum\ActionGroup::class)
	|| \Bitrix\Bizproc\Activity\Enum\ActionGroup::tryFrom('create') === null
	|| !\Bitrix\Main\Loader::includeModule('booking')
)
{
	return;
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActionGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Main\Localization\Loc;

$arActivityDescription =
	(new ActivityDescription(
		name: (string)Loc::getMessage('BOOKING_BWLC_DESCR_NAME'),
		description: (string)Loc::getMessage('BOOKING_BWLC_DESCR_DESCRIPTION'),
		type: [ActivityType::ACTIVITY->value, ActivityType::NODE_ACTION->value],
	))
		->setClass('BookingWaitListConvertActivity')
		->setGroups([ActivityGroup::BOOKING->value])
		->setNodeActionSettings([
			'HANDLES_DOCUMENT' => false,
			'ACTION_GROUP' => ActionGroup::CREATE->value,
		])
		->setReturn([
			'BookingId' => [
				'NAME' => (string)Loc::getMessage('BOOKING_BWLC_RETURN_BOOKING_ID'),
				'TYPE' => 'int',
			],
		])
		->toArray()
;

$arActivityDescription['SIDE_EFFECT'] = [
	'targets' => [],
	'safeValues' => [],
	'defaultMode' => 'skip',
];
