<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\Public\Feature\Node\ManualStartNodeFlag;
use Bitrix\Main\Config\Feature;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

$arActivityDescription = (new ActivityDescription(
	name: Loc::getMessage('BPAMST_DESCR_NAME') ?? '',
	description: Loc::getMessage('BPAMST_DESCR_DESCR') ?? '',
	type: [ ActivityType::TRIGGER->value ],
))
	->setClass('AutomationManualStartTrigger')
	->setExcluded(!Feature::isEnabled(ManualStartNodeFlag::class))
	->setGroups([ ActivityGroup::STARTER->value ])
	->setColorIndex(ActivityColorIndex::GREY->value)
	->setIcon(Outline::ROCKET->name)
	->toArray()
;
