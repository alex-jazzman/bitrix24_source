<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

if (!method_exists(\Bitrix\Bizproc\Activity\ActivityDescription::class, 'setNodeFailureReporter'))
{
	return;
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Dto\NodePorts;
use Bitrix\Bizproc\Activity\Dto\NodeSettings;
use Bitrix\Bizproc\Activity\Dto\Port;
use Bitrix\Bizproc\Activity\Dto\PortCollection;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityPortRole;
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
		Loc::getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_NAME') ?? '',
		Loc::getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_DESCRIPTION') ?? '',
		[ActivityType::NODE->value],
	))
		->setClass('VibecodeconnectorAppApiActivity')
		->setReturn([
			'IsTimeout' => [
				'Name' => Loc::getMessage('VIBECODECONNECTOR_APP_API_ACTIVITY_RETURN_IS_TIMEOUT') ?? '',
				'Type' => FieldType::BOOL,
			],
		])
		->setAdditionalResult(['ResponseFields'])
		->setNodeSettings(new NodeSettings(
			ports: new NodePorts(
				input: new PortCollection(new Port('i0', role: ActivityPortRole::Entry)),
				output: new PortCollection(new Port('o0')),
			),
		))
		->setExcluded(!$isAvailable)
		->setGroups([ActivityGroup::AI->value])
		->setColorIndex(ActivityColorIndex::PINK->value)
		->setIcon('VIBECODE')
		->setNodeFailureReporter()
;
