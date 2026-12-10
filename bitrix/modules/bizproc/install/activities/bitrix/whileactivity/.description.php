<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityPortRole;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\Activity\Enum\ActivityNodeType;
use Bitrix\Ui\Public\Enum\IconSet\Outline;
use Bitrix\Main\Localization\Loc;

$type = [ActivityType::ACTIVITY->value];
if (defined('Bitrix\Bizproc\Dev\ENV'))
{
	$type[] = ActivityType::NODE->value;
}

$arActivityDescription = (new ActivityDescription(
	name: Loc::getMessage('BPWA_DESCR_NAME'),
	description: Loc::getMessage('BPWA_DESCR_DESCR'),
	type: $type,
))
	->setCategory([
		'ID' => 'logic',
	])
	->setClass('WhileActivity')
	->setJsClass('WhileActivity')
	->setNodeType(ActivityNodeType::OPERATORS->value)
	->setNodeSettings(new \Bitrix\Bizproc\Activity\Dto\NodeSettings(
		ports: new \Bitrix\Bizproc\Activity\Dto\NodePorts(
			input: new \Bitrix\Bizproc\Activity\Dto\PortCollection(
				new \Bitrix\Bizproc\Activity\Dto\Port('i0', role: ActivityPortRole::Entry),
			),
			output: new \Bitrix\Bizproc\Activity\Dto\PortCollection(
				new \Bitrix\Bizproc\Activity\Dto\Port('o1', 1, 'out', role: ActivityPortRole::LoopExit),
				new \Bitrix\Bizproc\Activity\Dto\Port('o0', 2, '->>', role: ActivityPortRole::LoopBody),
			),
		)
	))
	->setColorIndex(ActivityColorIndex::GREY->value)
	->setGroups([ActivityGroup::WORKFLOW->value])
	->setIcon(Outline::REPEAT_CYCLE->name)
	->set('NODE_DESCRIPTION', Loc::getMessage('BPWA_NODE_DESCRIPTION') ?? '')
	->toArray()
;
