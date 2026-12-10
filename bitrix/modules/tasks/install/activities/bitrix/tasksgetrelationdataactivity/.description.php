<?php

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Main\Localization\Loc;
use Bitrix\Tasks\Integration\Bizproc\Document\Task;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

$arActivityDescription = (new ActivityDescription(
	name: Loc::getMessage('TASKS_GRDA_NAME'),
	description: Loc::getMessage('TASKS_GRDA_DESCRIPTION'),
	type: [ActivityType::NODE_ACTION->value],
))
	->setClass('TasksGetRelationDataActivity')
	->setJsClass(ActivityDescription::DEFAULT_ACTIVITY_JS_CLASS)
	->setCategory(['ID' => 'document'])
	->setFilter(['INCLUDE' => [Task::resolveDocumentType()]])
	->setNodeActionSettings(['HANDLES_DOCUMENT' => true])
	->setAdditionalResult(['SourceDocumentProperties', 'TargetEntityFields'])
	->toArray()
;
