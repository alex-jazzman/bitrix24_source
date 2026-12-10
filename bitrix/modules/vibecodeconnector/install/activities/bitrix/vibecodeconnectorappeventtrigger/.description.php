<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\FieldType;
use Bitrix\Main\DI\ServiceLocator;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Vibecodeconnector\Public\Service\AvailabilityService;

$isAvailable = Loader::includeModule('vibecodeconnector')
	&& ServiceLocator::getInstance()->get(AvailabilityService::class)->isAppApiNodeReady()
;

return
	(new ActivityDescription(
		Loc::getMessage('VIBECODECONNECTOR_APP_EVENT_TRIGGER_NAME') ?? '',
		Loc::getMessage('VIBECODECONNECTOR_APP_EVENT_TRIGGER_DESCRIPTION') ?? '',
		[ActivityType::TRIGGER->value],
	))
		->setClass('VibecodeconnectorAppEventTrigger')
		->setReturn([
			'Data' => [
				'Name' => Loc::getMessage('VIBECODECONNECTOR_APP_EVENT_TRIGGER_RETURN_DATA') ?? '',
				'Type' => FieldType::STRING,
			],
		])
		->setAdditionalResult(['JsonPath'])
		->setExcluded(!$isAvailable)
		->setGroups([
			ActivityGroup::STARTER->value,
			ActivityGroup::AI->value,
		])
		->setColorIndex(ActivityColorIndex::PINK->value)
		->setIcon('VIBECODE')
;
