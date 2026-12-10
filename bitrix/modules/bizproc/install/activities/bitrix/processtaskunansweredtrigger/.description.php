<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\Public\Activity\Trigger\ContextFields\ProcessTaskUnansweredTrigger;
use Bitrix\Bizproc\Public\Activity\Trigger\ProcessControl\ProcessControlTriggerDescription;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

if (!class_exists('CBPProcessTaskUnansweredTrigger'))
{
	\CBPRuntime::getRuntime()->includeActivityFile(ProcessTaskUnansweredTrigger::TYPE);
}

$arActivityDescription
	= ProcessControlTriggerDescription::apply(
		(new ActivityDescription(
			(string)Loc::getMessage('BIZPROC_PROCESS_TASK_UNANSWERED_TRIGGER_TITLE'),
			(string)Loc::getMessage('BIZPROC_PROCESS_TASK_UNANSWERED_TRIGGER_DESCRIPTION'),
			[ActivityType::TRIGGER->value],
		))
			->setClass(ProcessTaskUnansweredTrigger::TYPE)
			->setIcon(Outline::TASK->name)
			->setColorIndex(ActivityColorIndex::ORANGE->value),
		CBPProcessTaskUnansweredTrigger::class,
	)
		->toArray()
;
