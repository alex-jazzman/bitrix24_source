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
	|| \Bitrix\Bizproc\Activity\Enum\ActivityGroup::tryFrom('hr') === null
	|| \Bitrix\Bizproc\Activity\Enum\ActivityGroup::tryFrom('team_management') === null
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityColorIndex')
	|| \Bitrix\Bizproc\Activity\Enum\ActivityColorIndex::tryFrom(2) === null
	|| !enum_exists('\Bitrix\Ui\Public\Enum\IconSet\Outline')
	|| \Bitrix\Ui\Public\Enum\IconSet\Outline::tryFrom('o-structure-vertical') === null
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
use Bitrix\Ui\Public\Enum\IconSet\Outline;

\CBPRuntime::getRuntime()->includeActivityFile('structurepositionchangedtrigger');

$changeTypeOptions = CBPStructurePositionChangedTrigger::getChangeTypeOptions();
$roleOptions = CBPStructurePositionChangedTrigger::getRoleOptions();

$arActivityDescription =
	(new ActivityDescription(
		Loc::getMessage('HUMAN_RESOURCES_STRUCTURE_POSITION_TRIGGER_NAME') ?? '',
		Loc::getMessage('HUMAN_RESOURCES_STRUCTURE_POSITION_TRIGGER_DESCR') ?? '',
		[ActivityType::TRIGGER->value],
	))
		->setClass('StructurePositionChangedTrigger')
		->setGroups([
			ActivityGroup::STARTER->value,
			ActivityGroup::HR->value,
			ActivityGroup::TEAM_MANAGEMENT->value,
		])
		->setReturn([
			'USER' => [
				'Name' => Loc::getMessage('HUMAN_RESOURCES_STRUCTURE_POSITION_TRIGGER_RETURN_FIELD_USER') ?? '',
				'Type' => FieldType::USER,
			],
			'CHANGE_TYPE' => [
				'Name' => Loc::getMessage('HUMAN_RESOURCES_STRUCTURE_POSITION_TRIGGER_RETURN_FIELD_CHANGE_TYPE') ?? '',
				'Type' => FieldType::SELECT,
				'Options' => $changeTypeOptions,
			],
			'PREVIOUS_DEPARTMENT_IDS' => [
				'Name' => Loc::getMessage(
					'HUMAN_RESOURCES_STRUCTURE_POSITION_TRIGGER_RETURN_FIELD_PREVIOUS_DEPARTMENT_IDS',
				) ?? '',
				'Type' => FieldType::INT,
				'Multiple' => true,
			],
			'NEW_DEPARTMENT_IDS' => [
				'Name' => Loc::getMessage(
					'HUMAN_RESOURCES_STRUCTURE_POSITION_TRIGGER_RETURN_FIELD_NEW_DEPARTMENT_IDS',
				) ?? '',
				'Type' => FieldType::INT,
				'Multiple' => true,
			],
			'PREVIOUS_DEPARTMENTS' => [
				'Name' => Loc::getMessage(
					'HUMAN_RESOURCES_STRUCTURE_POSITION_TRIGGER_RETURN_FIELD_PREVIOUS_DEPARTMENTS',
				) ?? '',
				'Type' => FieldType::STRING,
				'Multiple' => true,
			],
			'NEW_DEPARTMENTS' => [
				'Name' => Loc::getMessage(
					'HUMAN_RESOURCES_STRUCTURE_POSITION_TRIGGER_RETURN_FIELD_NEW_DEPARTMENTS',
				) ?? '',
				'Type' => FieldType::STRING,
				'Multiple' => true,
			],
			'PREVIOUS_ROLE' => [
				'Name' => Loc::getMessage(
					'HUMAN_RESOURCES_STRUCTURE_POSITION_TRIGGER_RETURN_FIELD_PREVIOUS_ROLE',
				) ?? '',
				'Type' => FieldType::SELECT,
				'Options' => $roleOptions,
			],
			'NEW_ROLE' => [
				'Name' => Loc::getMessage('HUMAN_RESOURCES_STRUCTURE_POSITION_TRIGGER_RETURN_FIELD_NEW_ROLE') ?? '',
				'Type' => FieldType::SELECT,
				'Options' => $roleOptions,
			],
			'EventDateTime' => [
				'Name' => Loc::getMessage(
					'HUMAN_RESOURCES_STRUCTURE_POSITION_TRIGGER_RETURN_FIELD_EVENT_DATE_TIME',
				) ?? '',
				'Type' => FieldType::DATETIME,
			],
		])
		->setIcon(Outline::STRUCTURE_VERTICAL->name)
		->setColorIndex(ActivityColorIndex::ORANGE->value)
		->toArray()
;
