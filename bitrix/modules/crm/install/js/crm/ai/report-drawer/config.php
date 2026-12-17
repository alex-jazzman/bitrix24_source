<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\AiAssistant\Config\Feature;
use Bitrix\Main\Loader;

$isBitrixGptV2Available = Loader::includeModule('aiassistant')
	&& Feature::getInstance()->isBitrixGptV2Available('bitrixgpt_v2_available', 'im');

return [
	'js' => './dist/report-drawer.bundle.js',
	'css' => './dist/report-drawer.bundle.css',
	'rel' => [
		'crm.ai.launch-availability',
		'crm.audio-player',
		'crm.integration.analytics',
		'crm.mini-card',
		'crm.router',
		'crm.timeline.tools',
		'crm_common',
		'main.core',
		'main.core.events',
		'main.date',
		'main.popup',
		'main.sidepanel',
		'pull.client',
		'pull.queuemanager',
		'ui.a11y',
		'ui.analytics',
		'ui.buttons',
		'ui.buttons.icons',
		'ui.design-tokens',
		'ui.entity-selector',
		'ui.forms',
		'ui.icon-set.api.core',
		'ui.icon-set.crm',
		'ui.icon-set.outline',
		'ui.icons.b24',
		'ui.progressround',
		'ui.system.tooltip',
		'ui.system.typography.vue',
		'ui.typography',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.directives.hint',
		'ui.vue3.mixins.loc-mixin',
	],
	'skip_core' => false,
	'settings' => [
		'isBitrixGptV2Available' => $isBitrixGptV2Available,
	],
];
