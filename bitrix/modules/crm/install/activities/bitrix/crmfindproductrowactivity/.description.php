<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\Activity\Mixins\ChecksResolvedTargetAccessTrait;
use Bitrix\Bizproc\Activity\Mixins\EntityFilter;
use Bitrix\Bizproc\Activity\Mixins\TargetDocumentResolverTrait;
use Bitrix\Bizproc\FieldType;
use Bitrix\Crm\Activity\Access\CatalogAccessChecker;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;

if (
	!class_exists(ActivityDescription::class)
	|| !enum_exists(ActivityType::class)
	|| ActivityType::tryFrom('node_action') === null
	|| !defined(FieldType::class . '::CONDITIONGROUP')
	|| !trait_exists(EntityFilter::class)
	|| !trait_exists(TargetDocumentResolverTrait::class)
	|| !trait_exists(ChecksResolvedTargetAccessTrait::class)
)
{
	return;
}

$description = (new ActivityDescription(
	name: Loc::getMessage('CRM_BP_FPR_NAME') ?? '',
	description: Loc::getMessage('CRM_BP_FPR_DESCRIPTION') ?? '',
	type: [ActivityType::NODE_ACTION->value],
))
	->setClass('CrmFindProductRowActivity')
	->setJsClass(ActivityDescription::DEFAULT_ACTIVITY_JS_CLASS)
	->setReturn([
		'ProductRowId' => [
			'Name' => Loc::getMessage('CRM_BP_FPR_RETURN_PRODUCT_ROW_ID') ?? '',
			'Type' => FieldType::INT,
			'Required' => false,
			'Multiple' => false,
		],
	])
	->setNodeActionSettings([
		'HANDLES_DOCUMENT' => true,
	])
;

if (!Loader::includeModule('crm') || !CatalogAccessChecker::hasAccess())
{
	$description->setExcluded(true);
}

$arActivityDescription = $description->toArray();
