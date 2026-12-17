<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// The catalog includes every description in one loop, so a fatal here empties it whole: this file must
// stay silent on a portal whose bizproc, ui or tasks is older than the members it names.
if (
	!class_exists(\Bitrix\Bizproc\Activity\ActivityDescription::class)
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityType')
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityGroup')
	|| \Bitrix\Bizproc\Activity\Enum\ActivityType::tryFrom('trigger') === null
	|| \Bitrix\Bizproc\Activity\Enum\ActivityGroup::tryFrom('starter') === null
	|| \Bitrix\Bizproc\Activity\Enum\ActivityGroup::tryFrom('task_management') === null
	|| \Bitrix\Bizproc\Activity\Enum\ActivityGroup::tryFrom('task_distribution') === null
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityColorIndex')
	|| \Bitrix\Bizproc\Activity\Enum\ActivityColorIndex::tryFrom(1) === null
	|| !enum_exists('\Bitrix\Ui\Public\Enum\IconSet\Outline')
	|| \Bitrix\Ui\Public\Enum\IconSet\Outline::tryFrom('o-flag') === null
	|| !\Bitrix\Main\Loader::includeModule('tasks')
)
{
	return;
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\FieldType;
use Bitrix\Main\Localization\Loc;
use Bitrix\Tasks\Integration\Bizproc\Document\Task;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

$documentType = Task::resolveDocumentType();
$document = [
	'Name' => \CBPRuntime::getRuntime()->getDocumentService()->getDocumentTypeName($documentType),
	'Type' => FieldType::DOCUMENT,
	'Default' => $documentType,
];

$arActivityDescription =
	(new ActivityDescription(
		(string)Loc::getMessage('TASKS_STATUS_CHANGED_TRIGGER_NAME'),
		(string)Loc::getMessage('TASKS_STATUS_CHANGED_TRIGGER_DESCR'),
		[ActivityType::TRIGGER->value],
	))
		->setClass('TasksStatusChangedTrigger')
		->setGroups([
			ActivityGroup::STARTER->value,
			ActivityGroup::TASK_MANAGEMENT->value,
			ActivityGroup::TASK_DISTRIBUTION->value,
		])
		->setReturn([
			'Initiator' => [
				'Name' => (string)Loc::getMessage('TASKS_STATUS_CHANGED_TRIGGER_RETURN_FIELD_INITIATOR'),
				'Type' => FieldType::USER,
			],
			'PreviousStatus' => [
				'Name' => (string)Loc::getMessage('TASKS_STATUS_CHANGED_TRIGGER_RETURN_FIELD_PREVIOUS_STATUS'),
				'Type' => FieldType::SELECT,
				'Options' => Task::getStatusOptions(),
			],
			'EventDateTime' => [
				'Name' => (string)Loc::getMessage('TASKS_STATUS_CHANGED_TRIGGER_RETURN_FIELD_EVENT_DATE_TIME'),
				'Type' => FieldType::DATETIME,
			],
			'ReturnDocument' => $document,
		])
		->setIcon(Outline::FLAG->name)
		->setColorIndex(ActivityColorIndex::BLUE->value)
		->set('TEST_RUN_DOCUMENT', Task::getTestRunDeclaration())
		->toArray()
;
