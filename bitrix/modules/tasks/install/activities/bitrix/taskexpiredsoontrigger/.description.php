<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

if (
	!class_exists(\Bitrix\Bizproc\Activity\ActivityDescription::class)
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityType')
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityGroup')
	|| \Bitrix\Bizproc\Activity\Enum\ActivityType::tryFrom('trigger') === null
	|| \Bitrix\Bizproc\Activity\Enum\ActivityGroup::tryFrom('starter') === null
	|| \Bitrix\Bizproc\Activity\Enum\ActivityGroup::tryFrom('task_management') === null
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityColorIndex')
	|| \Bitrix\Bizproc\Activity\Enum\ActivityColorIndex::tryFrom(1) === null
	// Not offered until bizproc keeps the trigger registry and reports its changes:
	// otherwise the existing tasks never get a schedule.
	|| !class_exists(\Bitrix\Bizproc\Workflow\Template\Entity\WorkflowTemplateTriggerTable::class)
	|| !defined(\Bitrix\Bizproc\Workflow\Template\Entity\WorkflowTemplateTriggerTable::class . '::ON_TRIGGERS_CHANGED_EVENT')
	|| !enum_exists('\Bitrix\Ui\Public\Enum\IconSet\Outline')
	|| \Bitrix\Ui\Public\Enum\IconSet\Outline::tryFrom('o-alarm') === null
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
		(string)Loc::getMessage('TASK_EXPIRED_SOON_TRIGGER_NAME'),
		(string)Loc::getMessage('TASK_EXPIRED_SOON_TRIGGER_DESCR'),
		[ActivityType::TRIGGER->value],
	))
		->setClass('TaskExpiredSoonTrigger')
		->setGroups([
			ActivityGroup::STARTER->value,
			ActivityGroup::TASK_MANAGEMENT->value,
		])
		->setReturn([
			'TASK_DEADLINE' => [
				'Name' => (string)Loc::getMessage('TASK_EXPIRED_SOON_TRIGGER_RETURN_FIELD_TASK_DEADLINE'),
				'Type' => FieldType::DATETIME,
			],
			'ReturnDocument' => $document,
		])
		->setIcon(Outline::ALARM->name)
		->setColorIndex(ActivityColorIndex::BLUE->value)
		->set('TEST_RUN_DOCUMENT', Task::getTestRunDeclaration())
		->toArray()
;
