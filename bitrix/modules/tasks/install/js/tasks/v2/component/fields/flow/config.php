<?php

use Bitrix\Main\Loader;
use Bitrix\Tasks\Flow\FlowFeature;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

$isFeatureTriable = Loader::includeModule('tasks') && FlowFeature::isFeatureEnabledByTrial();

return [
	'css' => 'dist/flow.bundle.css',
	'js' => 'dist/flow.bundle.js',
	'rel' => [
		'main.core',
		'main.sidepanel',
		'tasks.v2.component.elements.field-add',
		'tasks.v2.component.elements.hover-pill',
		'tasks.v2.const',
		'tasks.v2.core',
		'tasks.v2.lib.analytics',
		'tasks.v2.lib.entity-selector-dialog',
		'tasks.v2.lib.field-highlighter',
		'tasks.v2.provider.service.flow-service',
		'tasks.v2.provider.service.group-service',
		'tasks.v2.provider.service.task-service',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.system.chip.vue',
	],
	'skip_core' => false,
	'settings' => [
		'isFeatureTriable' => $isFeatureTriable,
	],
];
