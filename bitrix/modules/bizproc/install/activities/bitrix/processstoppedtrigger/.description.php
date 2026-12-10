<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\Public\Activity\Trigger\ContextFields\ProcessStoppedTrigger;
use Bitrix\Bizproc\Public\Activity\Trigger\ProcessControl\ProcessControlTriggerDescription;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

if (!class_exists('CBPProcessStoppedTrigger'))
{
	\CBPRuntime::getRuntime()->includeActivityFile(ProcessStoppedTrigger::TYPE);
}

$arActivityDescription
	= ProcessControlTriggerDescription::apply(
		(new ActivityDescription(
			(string)Loc::getMessage('BIZPROC_PROCESS_STOPPED_TRIGGER_TITLE'),
			(string)Loc::getMessage('BIZPROC_PROCESS_STOPPED_TRIGGER_DESCRIPTION'),
			[ActivityType::TRIGGER->value],
		))
			->setClass(ProcessStoppedTrigger::TYPE)
			->setIcon(Outline::STOP_HAND->name)
			->setColorIndex(ActivityColorIndex::ORANGE->value),
		CBPProcessStoppedTrigger::class,
	)
		->toArray()
;
