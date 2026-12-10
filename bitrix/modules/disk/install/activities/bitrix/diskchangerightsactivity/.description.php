<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// The designer reads every description in one loop, so a fatal here empties the whole catalog;
// disk and bizproc arrive in independent updates.
if (
	!class_exists(\Bitrix\Bizproc\Activity\ActivityDescription::class)
	|| !enum_exists(\Bitrix\Bizproc\Activity\Enum\ActivityType::class)
	|| !enum_exists(\Bitrix\Bizproc\Activity\Enum\ActivityGroup::class)
	|| !enum_exists(\Bitrix\Bizproc\Activity\Enum\ActivityColorIndex::class)
	|| !enum_exists(\Bitrix\Ui\Public\Enum\IconSet\Outline::class)
)
{
	return;
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

$arActivityDescription =
	(new ActivityDescription(
		name: (string)Loc::getMessage('BPDCHR_DESCR_NAME'),
		description: (string)Loc::getMessage('BPDCHR_DESCR_DESCR'),
		type: [ActivityType::ACTIVITY->value, ActivityType::NODE->value],
	))
		->setClass('DiskChangeRightsActivity')
		->setJsClass(ActivityDescription::DEFAULT_ACTIVITY_JS_CLASS)
		->setCategory([
			'ID' => 'document',
			'OWN_ID' => 'disk',
			'OWN_NAME' => (string)Loc::getMessage('BPDCHR_DESCR_CATEGORY'),
		])
		->setColorIndex(ActivityColorIndex::BLUE->value)
		->setGroups([ActivityGroup::OTHER_OPERATIONS->value])
		->setIcon(Outline::KEY->name)
		->toArray()
;
