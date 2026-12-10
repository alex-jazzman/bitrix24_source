<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\Public\Activity\Trigger\ContextFields\ProcessRunTooLongTrigger;
use Bitrix\Bizproc\Public\Activity\Trigger\ProcessControl\ProcessControlTriggerDescription;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

if (!class_exists('CBPProcessRunTooLongTrigger'))
{
	\CBPRuntime::getRuntime()->includeActivityFile(ProcessRunTooLongTrigger::TYPE);
}

$arActivityDescription
	= ProcessControlTriggerDescription::apply(
		(new ActivityDescription(
			(string)Loc::getMessage('BIZPROC_PROCESS_RUN_TOO_LONG_TRIGGER_TITLE'),
			(string)Loc::getMessage('BIZPROC_PROCESS_RUN_TOO_LONG_TRIGGER_DESCRIPTION'),
			[ActivityType::TRIGGER->value],
		))
			->setClass(ProcessRunTooLongTrigger::TYPE)
			->setIcon(Outline::CLOCK->name)
			->setColorIndex(ActivityColorIndex::ORANGE->value),
		CBPProcessRunTooLongTrigger::class,
	)
		->toArray()
;
