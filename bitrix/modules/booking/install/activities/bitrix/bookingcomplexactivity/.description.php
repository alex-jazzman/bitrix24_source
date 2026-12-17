<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// booking and bizproc arrive in independent updates.
if (
	!enum_exists(\Bitrix\Bizproc\Activity\Enum\ActivityGroup::class)
	|| \Bitrix\Bizproc\Activity\Enum\ActivityGroup::tryFrom('booking') === null
	|| !enum_exists(\Bitrix\Bizproc\Activity\Enum\ActivityNodeType::class)
	|| \Bitrix\Bizproc\Activity\Enum\ActivityNodeType::tryFrom('complex') === null
	|| !enum_exists(\Bitrix\Ui\Public\Enum\IconSet\Outline::class)
	|| \Bitrix\Ui\Public\Enum\IconSet\Outline::tryFrom('o-online-booking') === null
	|| !class_exists(\Bitrix\Bizproc\Activity\Dto\Complex\Settings::class)
	|| !class_exists(\Bitrix\Bizproc\Activity\Dto\Complex\NodeActionDictionary::class)
	|| !class_exists(\Bitrix\Bizproc\Activity\Dto\Complex\NodeAction::class)
	|| !method_exists(\Bitrix\Bizproc\Activity\Dto\Complex\BlockAvailability::class, 'legacyDefault')
	|| !\Bitrix\Main\Loader::includeModule('booking')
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
use Bitrix\Bizproc\Internal\Config\BookingNodesFeature;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

$arActivityDescription =
	(new ActivityDescription(
		name: (string)Loc::getMessage('BOOKING_COMPLEX_ACTIVITY_NAME'),
		description: (string)Loc::getMessage('BOOKING_COMPLEX_ACTIVITY_DESCRIPTION'),
		type: [ActivityType::NODE->value],
	))
		->setClass('BookingComplexActivity')
		->setNodeType(ActivityNodeType::COMPLEX->value)
		->setGroups([ActivityGroup::BOOKING->value])
		->setIcon(Outline::ONLINE_BOOKING->name)
		->setColorIndex(ActivityColorIndex::BLUE->value)
		->setExcluded(!class_exists(BookingNodesFeature::class) || !BookingNodesFeature::isEnabled())
		->setComplexActivitySettings(
			new Complex\Settings(
				actionDictionary: new Complex\NodeActionDictionary(
					new Complex\NodeAction(
						activityCode: 'bookingaddactivity',
						sort: 100,
					),
					new Complex\NodeAction(
						activityCode: 'bookingupdateactivity',
						sort: 200,
					),
					new Complex\NodeAction(
						activityCode: 'bookingsetstatusactivity',
						sort: 300,
					),
					new Complex\NodeAction(
						activityCode: 'bookingcancelactivity',
						sort: 400,
					),
					new Complex\NodeAction(
						activityCode: 'bookingwaitlistaddactivity',
						sort: 500,
					),
					new Complex\NodeAction(
						activityCode: 'bookingwaitlistupdateactivity',
						sort: 600,
					),
					new Complex\NodeAction(
						activityCode: 'bookingwaitlistconvertactivity',
						sort: 700,
					),
				),
				availableBlocks: Complex\BlockAvailability::legacyDefault(filter: true, relations: false),
			),
		)
		->setAdditionalResult(['FilterReturnPropertiesMap'])
		->set('PROPERTIES', ['BaseSettingsAction' => 'bookingaddactivity'])
		->toArray()
;
