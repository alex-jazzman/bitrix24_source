<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// Supports named one by one, with an early return: on an older kernel the description must declare
// nothing rather than die on a missing class, enum or factory of the node settings.
if (
	!class_exists(\Bitrix\Bizproc\Activity\ActivityDescription::class)
	|| !method_exists(\Bitrix\Bizproc\Activity\ActivityDescription::class, 'setComplexActivitySettings')
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityType')
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityGroup')
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityColorIndex')
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityNodeType')
	|| !class_exists(\Bitrix\Bizproc\Activity\Dto\Complex\Settings::class)
	|| !method_exists(\Bitrix\Bizproc\Activity\Dto\Complex\BlockAvailability::class, 'legacyDefault')
	|| !enum_exists('\Bitrix\Ui\Public\Enum\IconSet\Outline')
	|| !class_exists(\Bitrix\Bizproc\Public\Activity\BaseComplexActivity::class)
	|| !interface_exists(\Bitrix\Bizproc\Public\Activity\Interface\FixedDocumentComplexActivity::class)
	|| !interface_exists(\Bitrix\Bizproc\Public\Activity\Interface\NodeFilterMetadataProvider::class)
)
{
	return;
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Dto\Complex;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityNodeType;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Main\Config\Option;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

$arActivityDescription =
	(new ActivityDescription(
		(string)Loc::getMessage('NOTE_COMPLEX_ACTIVITY_NAME'),
		(string)Loc::getMessage('NOTE_COMPLEX_ACTIVITY_DESCR'),
		[ActivityType::NODE->value],
	))
		->setClass('NoteComplexActivity')
		->setNodeType(ActivityNodeType::COMPLEX->value)
		->setGroups([ActivityGroup::DIGITAL_WORKPLACE->value])
		->setIcon(Outline::KNOWLEDGE_BASE->name)
		->setColorIndex(ActivityColorIndex::BLUE->value)
		// One call for two conditions: complex nodes are hidden by the portal option the rollout of every
		// other complex node uses, and the node is useless without the knowledge base itself. Option::get
		// is cached, which matters because a description is executed many times per designer request.
		->setExcluded(
			(bool)Option::get('bizproc', 'complex_activity_excluded', 1)
			|| !Loader::includeModule('note'),
		)
		// The single marker of "served by the unified panel". Without it the panel does not serve the node
		// and the dictionary of actions is never assembled. The dictionary is a white list: an action that
		// is not named here the platform will not let inside, checked on every entry into a template.
		->setComplexActivitySettings(
			new Complex\Settings(
				actionDictionary: new Complex\NodeActionDictionary(
					new Complex\NodeAction(
						activityCode: 'noteupdatedocumentactivity',
						sort: 100,
					),
					new Complex\NodeAction(
						activityCode: 'notesubscribeuseractivity',
						sort: 200,
					),
				),
				availableBlocks: Complex\BlockAvailability::legacyDefault(filter: true, relations: false),
			),
		)
		->setAdditionalResult(['FilterReturnPropertiesMap'])
		->set('PROPERTIES', ['BaseSettingsAction' => 'noteupdatedocumentactivity'])
		->toArray()
;
