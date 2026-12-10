<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Main\Localization\Loc;

$description = (new ActivityDescription(
	Loc::getMessage('BPNSWA_DESCR_NAME'),
	Loc::getMessage('BPNSWA_DESCR_DESCRIPTION'),
	[],
))
	->setClass('NodeSubWorkflowActivity')
	->setAdditionalResult(['Outputs'])
;

$arActivityDescription = $description->toArray();
