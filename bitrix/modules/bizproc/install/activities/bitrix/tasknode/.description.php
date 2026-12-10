<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Dto\NodePorts;
use Bitrix\Bizproc\Activity\Dto\NodeSettings;
use Bitrix\Bizproc\Activity\Dto\Port;
use Bitrix\Bizproc\Activity\Dto\PortCollection;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityNodeType;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\FieldType;
use Bitrix\Bizproc\Public\Feature\Node\TaskNodeFlag;
use Bitrix\Main\Config\Feature;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

$arActivityDescription = (new ActivityDescription(
	name: Loc::getMessage('BIZPROC_TASK_NODE_DESCR_NAME') ?? '',
	description: Loc::getMessage('BIZPROC_TASK_NODE_DESCR_DESCR') ?? '',
	type: [ActivityType::NODE->value],
))
	->setClass('TaskNode')
	->setNodeType(ActivityNodeType::OPERATORS->value)
	->setExcluded(!Feature::isEnabled(TaskNodeFlag::class))
	->setGroups([ ActivityGroup::TASK_DISTRIBUTION->value ])
	->setColorIndex(ActivityColorIndex::BLUE->value)
	->setIcon(Outline::TASK->name)
	->setReturn([
		'SelectedButtonId' => [
			'Name' => Loc::getMessage('BIZPROC_TASK_NODE_DESCR_RETURN_BUTTON_ID') ?? '',
			'Type' => FieldType::STRING,
		],
		'SelectedButtonTitle' => [
			'Name' => Loc::getMessage('BIZPROC_TASK_NODE_DESCR_RETURN_BUTTON_TITLE') ?? '',
			'Type' => FieldType::STRING,
		],
		'IsTimeout' => [
			'Name' => Loc::getMessage('BIZPROC_TASK_NODE_DESCR_RETURN_IS_TIMEOUT') ?? '',
			'Type' => FieldType::BOOL,
		],
		'ChainStepIndex' => [
			'Name' => Loc::getMessage('BIZPROC_TASK_NODE_DESCR_RETURN_CHAIN_STEP_INDEX') ?? '',
			'Type' => FieldType::INT,
		],
		'ChainStepCount' => [
			'Name' => Loc::getMessage('BIZPROC_TASK_NODE_DESCR_RETURN_CHAIN_STEP_COUNT') ?? '',
			'Type' => FieldType::INT,
		],
	])
	// the response fields are set up per node, so their returns are a map the node fills on save
	// ({@see CBPTaskNode::RETURN_RESPONSE_FIELDS_MAP})
	->setAdditionalResult(['ResponseFieldsReturn'])
	->setNodeSettings(
		new NodeSettings(
			// output ports are not static: they are built from the node button configuration
			ports: new NodePorts(
				input: new PortCollection(new Port('i0')),
			),
		)
	)
	->toArray()
;

$arActivityDescription['SIDE_EFFECT'] = [
	'targets' => [
		['id' => 'executors', 'path' => ['Users'], 'field' => 'Users', 'emptyValue' => [], 'source' => 'owner'],
		['id' => 'chain', 'path' => ['ChainSource'], 'field' => 'ChainSource', 'emptyValue' => [], 'source' => 'owner'],
		[
			'id' => 'overdue',
			'path' => ['OverdueAction'],
			'field' => 'OverdueAction',
			'emptyValue' => [],
			'sameAs' => ['Users' => 'executors'],
		],
	],
	'safeValues' => [
		['path' => ['DelegationType'], 'value' => CBPTaskDelegationType::None],
	],
	'defaultMode' => 'test',
];
