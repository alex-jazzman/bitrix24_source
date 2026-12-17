<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// The designer includes every description in one loop, so a fatal here empties the whole catalog;
// booking and bizproc arrive in independent updates, so the checks below cover the newest members this file names.
if (
	!enum_exists(\Bitrix\Bizproc\Activity\Enum\ActivityGroup::class)
	|| \Bitrix\Bizproc\Activity\Enum\ActivityGroup::tryFrom('booking') === null
	|| !enum_exists(\Bitrix\Ui\Public\Enum\IconSet\Outline::class)
	|| \Bitrix\Ui\Public\Enum\IconSet\Outline::tryFrom('o-refresh') === null
	|| !\Bitrix\Main\Loader::includeModule('booking')
)
{
	return;
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\Internal\Config\BookingNodesFeature;
use Bitrix\Bizproc\FieldType;
use Bitrix\Booking\Internals\Integration\Bizproc\BookingDocument;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

if (!class_exists('CBPBookingStatusChangedTrigger'))
{
	\CBPRuntime::getRuntime()->includeActivityFile('bookingstatuschangedtrigger');
}

$statusOptions = class_exists('CBPBookingStatusChangedTrigger')
	? CBPBookingStatusChangedTrigger::getStatusOptions()
	: []
;

$arActivityDescription =
	(new ActivityDescription(
		(string)Loc::getMessage('BOOKING_STATUS_CHANGED_TRIGGER_NAME'),
		(string)Loc::getMessage('BOOKING_STATUS_CHANGED_TRIGGER_DESCR'),
		[ActivityType::TRIGGER->value],
	))
		->setClass('BookingStatusChangedTrigger')
		->setExcluded(!class_exists(BookingNodesFeature::class) || !BookingNodesFeature::isEnabled())
		->setGroups([
			ActivityGroup::STARTER->value,
			ActivityGroup::BOOKING->value,
		])
		->setReturn([
			'BookingId' => [
				'Name' => (string)Loc::getMessage('BOOKING_STATUS_CHANGED_TRIGGER_RETURN_FIELD_BOOKING_ID'),
				'Type' => FieldType::INT,
			],
			'DateFrom' => [
				'Name' => (string)Loc::getMessage('BOOKING_STATUS_CHANGED_TRIGGER_RETURN_FIELD_DATE_FROM'),
				'Type' => FieldType::DATETIME,
			],
			'DateTo' => [
				'Name' => (string)Loc::getMessage('BOOKING_STATUS_CHANGED_TRIGGER_RETURN_FIELD_DATE_TO'),
				'Type' => FieldType::DATETIME,
			],
			'Contact' => [
				'Name' => (string)Loc::getMessage('BOOKING_STATUS_CHANGED_TRIGGER_RETURN_FIELD_CONTACT'),
				'Type' => FieldType::ENTITYSELECTOR,
				'Settings' => BookingDocument::getContactSelectorSettings(),
			],
			'Status' => [
				'Name' => (string)Loc::getMessage('BOOKING_STATUS_CHANGED_TRIGGER_RETURN_FIELD_STATUS'),
				'Type' => FieldType::SELECT,
				'Options' => $statusOptions,
			],
			'DealId' => [
				'Name' => (string)Loc::getMessage('BOOKING_STATUS_CHANGED_TRIGGER_RETURN_FIELD_DEAL_ID'),
				'Type' => FieldType::INT,
			],
		])
		->setIcon(Outline::REFRESH->name)
		->setColorIndex(ActivityColorIndex::BLUE->value)
		->set('TEST_RUN_DOCUMENT', BookingDocument::getTestRunDeclaration())
		->toArray()
;
