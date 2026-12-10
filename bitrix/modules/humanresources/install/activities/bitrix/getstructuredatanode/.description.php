<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// The catalog of activities is read on any portal the package reaches, so nothing here may assume that
// either side of the node can be loaded. The flag stays a bizproc one - humanresources declares no flags
// of its own - and the reads below are humanresources classes, which autoload only once the module is in.
if (
	!class_exists(\Bitrix\Bizproc\Public\Feature\Node\GetStructureDataNodeFlag::class)
	|| !\Bitrix\Main\Loader::includeModule('humanresources')
)
{
	return;
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityNodeType;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\FieldType;
use Bitrix\Bizproc\Public\Feature\Node\GetStructureDataNodeFlag;
use Bitrix\HumanResources\Integration\Bizproc\StructureDataReader;
use Bitrix\HumanResources\Type\NodeEntityType;
use Bitrix\Main\Config\Feature;
use Bitrix\Main\Localization\Loc;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

$arActivityDescription = (new ActivityDescription(
	name: Loc::getMessage('BPGSDN_DESCR_NAME') ?? '',
	description: Loc::getMessage('BPGSDN_DESCR_DESCR') ?? '',
	type: [ActivityType::NODE->value],
))
	->setClass('GetStructureDataNode')
	->setNodeType(ActivityNodeType::SIMPLE->value)
	->setExcluded(
		!Feature::isEnabled(GetStructureDataNodeFlag::class)
		// Departments alone: a portal without cross-functional teams still has a structure to read, and
		// the kind of node is a setting the node validates on its own.
		|| !(new StructureDataReader())->isAvailable([NodeEntityType::DEPARTMENT])
	)
	->setJsClass(ActivityDescription::DEFAULT_ACTIVITY_JS_CLASS)
	->setGroups([ActivityGroup::HR->value])
	->setColorIndex(ActivityColorIndex::ORANGE->value)
	->setIcon(Outline::DEPARTMENT->name)
	->setReturn([
		'NodeIds' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_NODE_IDS') ?? '',
			'TYPE' => FieldType::INT,
			'MULTIPLE' => true,
		],
		'NodeNames' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_NODE_NAMES') ?? '',
			'TYPE' => FieldType::STRING,
			'MULTIPLE' => true,
		],
		'NodeTypes' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_NODE_TYPES') ?? '',
			'TYPE' => FieldType::STRING,
			'MULTIPLE' => true,
		],
		'NodeActiveFlags' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_NODE_ACTIVE_FLAGS') ?? '',
			'TYPE' => FieldType::BOOL,
			'MULTIPLE' => true,
		],
		'NodeParentIds' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_NODE_PARENT_IDS') ?? '',
			'TYPE' => FieldType::INT,
			'MULTIPLE' => true,
		],
		'NodeLevels' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_NODE_LEVELS') ?? '',
			'TYPE' => FieldType::INT,
			'MULTIPLE' => true,
		],
		'NodePaths' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_NODE_PATHS') ?? '',
			'TYPE' => FieldType::STRING,
			'MULTIPLE' => true,
		],
		'NodesJson' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_NODES_JSON') ?? '',
			'TYPE' => FieldType::TEXT,
		],
		'NodesCount' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_NODES_COUNT') ?? '',
			'TYPE' => FieldType::INT,
		],
		'MemberUsers' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_MEMBER_USERS') ?? '',
			'TYPE' => FieldType::USER,
			'MULTIPLE' => true,
		],
		'MemberNodeIds' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_MEMBER_NODE_IDS') ?? '',
			'TYPE' => FieldType::INT,
			'MULTIPLE' => true,
		],
		'MemberRoleCodes' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_MEMBER_ROLE_CODES') ?? '',
			'TYPE' => FieldType::STRING,
			'MULTIPLE' => true,
		],
		'MembersJson' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_MEMBERS_JSON') ?? '',
			'TYPE' => FieldType::TEXT,
		],
		'MembersCount' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_MEMBERS_COUNT') ?? '',
			'TYPE' => FieldType::INT,
		],
		'HeadUsers' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_HEAD_USERS') ?? '',
			'TYPE' => FieldType::USER,
			'MULTIPLE' => true,
		],
		'DeputyUsers' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_DEPUTY_USERS') ?? '',
			'TYPE' => FieldType::USER,
			'MULTIPLE' => true,
		],
		'EmployeeUsers' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_EMPLOYEE_USERS') ?? '',
			'TYPE' => FieldType::USER,
			'MULTIPLE' => true,
		],
		'Users' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_USERS') ?? '',
			'TYPE' => FieldType::USER,
			'MULTIPLE' => true,
		],
		'Truncated' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_TRUNCATED') ?? '',
			'TYPE' => FieldType::BOOL,
		],
		'Succeeded' => [
			'NAME' => Loc::getMessage('BPGSDN_DESCR_RESULT_SUCCEEDED') ?? '',
			'TYPE' => FieldType::BOOL,
		],
	])
	->toArray()
;
