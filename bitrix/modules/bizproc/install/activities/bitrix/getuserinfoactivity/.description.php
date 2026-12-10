<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityNodeType;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

$arActivityDescription = (new ActivityDescription(
	name: Loc::getMessage('BPGUIA_DESCR_NAME_1') ?? '',
	description: Loc::getMessage('BPGUIA_DESCR_DESCR_MSGVER_1') ?? '',
	type: [
		ActivityType::ACTIVITY->value,
		ActivityType::ROBOT->value,
		ActivityType::NODE->value,
	],
))
	->setCategory([
		'ID' => 'other',
	])
	->setClass('GetUserInfoActivity')
	->setJsClass(ActivityDescription::DEFAULT_ACTIVITY_JS_CLASS)
	->setRobotSettings([
		'CATEGORY' => 'employee',
		'GROUP' => ['other'],
		'SORT' => 3400,
		'IS_SUPPORTING_ROBOT' => true,
	])
	->setNodeType(ActivityNodeType::SIMPLE->value)
	->setGroups([ActivityGroup::HR->value])
	->setColorIndex(ActivityColorIndex::BLUE->value)
	->setIcon(Outline::PERSON_SEARCH->name)
	->toArray()
;

$userService = CBPRuntime::getRuntime()->getUserService();
foreach ($userService->getUserBaseFields() as $key => $property)
{
	$arActivityDescription['RETURN']['USER_' . $key] = array_change_key_case($property, CASE_UPPER);
}
// compatibility
$arActivityDescription['RETURN']['IS_ABSENT'] = [
	'NAME' => Loc::getMessage('BPGUIA_DESCR_IS_ABSENT'),
	'TYPE' => 'bool',
];
$arActivityDescription['RETURN']['TIMEMAN_STATUS'] = [
	'NAME' => Loc::getMessage('BPGUIA_DESCR_TIMEMAN_STATUS'),
	'TYPE' => 'string',
];

foreach ($userService->getUserExtendedFields() as $key => $property)
{
	if ($key === 'UF_DEPARTMENT')
	{
		unset($arActivityDescription['RETURN']['USER_UF_DEPARTMENT']);
		$key = 'USER_UF_DEPARTMENT';
	}

	$arActivityDescription['RETURN'][$key] = array_change_key_case($property, CASE_UPPER);
}
