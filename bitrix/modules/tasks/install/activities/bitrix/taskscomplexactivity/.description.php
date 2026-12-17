<?php

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityNodeType;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\Activity\Enum\NodeBlockType;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die;
}

use Bitrix\Bizproc\Activity\Dto\Complex;

$relationActionArgs = [];
if (property_exists(Complex\Settings::class, 'relationAction'))
{
	$relationActionArgs['relationAction'] = new Complex\NodeAction(
		activityCode: 'tasksgetrelationdataactivity',
	);
}

$availableBlocksArgs = [];
if (
	property_exists(Complex\Settings::class, 'availableBlocks')
	&& method_exists(Complex\BlockAvailability::class, 'legacyDefault')
	&& method_exists(Complex\BlockAvailability::class, 'set')
	&& property_exists(Complex\AvailableBlock::class, 'constraints')
	&& enum_exists(NodeBlockType::class)
	&& defined(NodeBlockType::class . '::RELATIONS')
)
{
	$availableBlocksArgs['availableBlocks'] = Complex\BlockAvailability::legacyDefault(filter: true, relations: true)
		->set(NodeBlockType::RELATIONS, new Complex\AvailableBlock(available: true, constraints: ['maxItems' => 1]))
	;
}

$arActivityDescription = (new ActivityDescription(
	name: Loc::GetMessage('TASKS_COMPLEX_ACTIVITY_NAME'),
	description: Loc::GetMessage('TASKS_COMPLEX_ACTIVITY_DESCRIPTION_MSGVER_1'),
	type: [ActivityType::NODE->value],
))
	->setClass('TasksComplexActivity')
	->setCategory([
		'OWN_ID' => 'tasks',
		'OWN_NAME' => Loc::getMessage('TASKS_COMPLEX_ACTIVITY_NAME'),
	])
	->setNodeType(ActivityNodeType::COMPLEX->value)
	->setGroups([ ActivityGroup::TASK_DISTRIBUTION->value, ActivityGroup::TASK_MANAGEMENT->value ])
	->setColorIndex(ActivityColorIndex::BLUE->value)
	->setIcon(Outline::TASK->name)
	->setExcluded(
		(bool)\Bitrix\Main\Config\Option::get('bizproc', 'complex_activity_excluded', 1),
	)
	->setAdditionalResult(['FilterReturnPropertiesMap', 'RelationReturnPropertiesMap'])
	->setComplexActivitySettings(
		new Complex\Settings(
			...$relationActionArgs,
			...$availableBlocksArgs,
			actionDictionary: new Complex\NodeActionDictionary(
				new Complex\NodeAction(
					activityCode: 'task2activity',
					sort: 100,
				),
				new Complex\NodeAction(
					activityCode: 'tasksgetdocumentactivity',
					sort: 200,
				),
				new Complex\NodeAction(
					activityCode: 'tasksupdatetaskactivity',
					sort: 300,
				),
				new Complex\NodeAction(
					activityCode: 'tasksaddresultactivity',
					sort: 350,
				),
				new Complex\NodeAction(
					activityCode: 'taskschangestatusactivity',
					customName: Loc::getMessage('TASKS_COMPLEX_ACTIVITY_NODE_ACTION_CHANGE_STATUS'),
					sort: 400,
				),
				new Complex\NodeAction(
					activityCode: 'taskschangeresponsibleactivity',
					sort: 500,
				),
				new Complex\NodeAction(
					activityCode: 'tasksdeletetaskactivity',
					customName: Loc::getMessage('TASKS_COMPLEX_ACTIVITY_NODE_ACTION_DELETE_TASK'),
					sort: 600,
				),
			),
		),
	)
	->set('PROPERTIES', ['BaseSettingsAction' => 'tasksupdatetaskactivity'])
	->toArray()
;
