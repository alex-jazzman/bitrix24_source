<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Dto\Complex;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\Activity\Enum\ActivityNodeType;
use Bitrix\Bizproc\Activity\Enum\NodeBlockType;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

$arActivityDescription = (new ActivityDescription(
	name: Loc::getMessage('BPIEA_DESCR_NAME'),
	description: Loc::getMessage('BPIEA_DESCR_DESCR'),
	type: [ActivityType::NODE->value],
))
	->setClass('SwitchNode')
	->setNodeType(ActivityNodeType::COMPLEX->value)
	->setColorIndex(ActivityColorIndex::GREY->value)
	->setGroups([ActivityGroup::WORKFLOW->value])
	->setIcon(Outline::CONDITION->name)
	// The node routes its inputs to its outputs and does nothing else, so it offers the two blocks that
	// routing is written with and no action of its own. Declaring the settings is also what tells the
	// editor to open the unified panel for the node - ActivityDescription::isServedByUnifiedPanel().
	->setComplexActivitySettings(
		new Complex\Settings(
			actionDictionary: new Complex\NodeActionDictionary(),
			availableBlocks: Complex\BlockAvailability::fromMap([
				NodeBlockType::BASE_SETTINGS->value => new Complex\AvailableBlock(available: false),
				NodeBlockType::CONDITION->value => new Complex\AvailableBlock(available: true),
				NodeBlockType::ACTION->value => new Complex\AvailableBlock(available: false),
				NodeBlockType::FILTER->value => new Complex\AvailableBlock(available: false),
				NodeBlockType::OUTPUT->value => new Complex\AvailableBlock(available: true),
				NodeBlockType::GROUP->value => new Complex\AvailableBlock(available: false),
				NodeBlockType::RELATIONS->value => new Complex\AvailableBlock(available: false),
				NodeBlockType::STORAGES->value => new Complex\AvailableBlock(available: false),
			]),
			useGlobalActionCatalog: false,
		),
	)
	->toArray()
;
