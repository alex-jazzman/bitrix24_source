<?php
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED!==true) die();

use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Socialnetwork\V2\Feature;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

$isNewProjectsOn = (CModule::IncludeModule("socialnetwork") && Feature::isNewProjectsOn());
$messageSuffix = ($isNewProjectsOn ? '_V2' : '');

$arActivityDescription = array(
	"NAME" => GetMessage("BPCWG_DESCR_NAME2" . $messageSuffix),
	"DESCRIPTION" => GetMessage("BPCWG_DESCR_DESCR2" . $messageSuffix),
	"NODE_DESCRIPTION" => GetMessage("BPCWG_NODE_DESCRIPTION" . $messageSuffix) ?? '',
	"TYPE" => ["activity", "node"],
	"CLASS" => "CreateWorkGroup",
	"JSCLASS" => "BizProcActivity",
	"CATEGORY" => array(
		"ID" => "other",
	),
	"RETURN" => array(
		"GroupId" => array(
			"NAME" => GetMessage("BPCWG_GROUP_ID" . $messageSuffix),
			"TYPE" => "int",
		),
	),
);

if (class_exists(Outline::class) && class_exists(ActivityColorIndex::class))
{
	$arActivityDescription += [
		'GROUPS' => [
			ActivityGroup::INTERNAL_COMMUNICATION->value,
		],
		'COLOR_INDEX' => ActivityColorIndex::BLUE->value,
		'NODE_ICON' => Outline::GROUP->name,
	];
}

$arActivityDescription['SIDE_EFFECT'] = [
	'targets' => [
		[
			'id' => 'group_owner',
			'path' => ['OwnerId'],
			'field' => 'OwnerId',
			'emptyValue' => [],
			'source' => 'owner',
		],
		[
			'id' => 'members',
			'path' => ['Users'],
			'field' => 'Users',
			'emptyValue' => [],
		],
	],
	'safeValues' => [],
	'defaultMode' => 'skip',
];
