<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityNodeType;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\Internal\Config\WorkflowObserversFeature;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

$arActivityDescription = (new ActivityDescription(
	name: Loc::getMessage('BPUON_DESCR_NAME') ?? '',
	description: Loc::getMessage('BPUON_DESCR_DESCR') ?? '',
	type: [ActivityType::NODE->value],
))
	->setClass('UpdateObserversNode')
	->setNodeType(ActivityNodeType::SIMPLE->value)
	->setExcluded(!WorkflowObserversFeature::isEnabled())
	->setJsClass(ActivityDescription::DEFAULT_ACTIVITY_JS_CLASS)
	->setGroups([ActivityGroup::WORKFLOW->value])
	->setColorIndex(ActivityColorIndex::GREY->value)
	->setIcon(Outline::OBSERVER->name)
	->setNodeFailureReporter()
	->toArray()
;
