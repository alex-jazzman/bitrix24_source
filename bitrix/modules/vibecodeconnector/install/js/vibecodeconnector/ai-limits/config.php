<?php

use Bitrix\Intranet\Integration\Market\Label;
use Bitrix\Main\Loader;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/ai-limits.bundle.js',
    'css' => './dist/ai-limits.bundle.css',
    'namespace' => 'BX.Vibecodeconnector',
    'rel' => [
		'intranet.vibe-balance-format',
		'main.core',
		'main.core.events',
		'main.date',
		'main.loader',
		'main.popup',
		'main.sidepanel',
		'ui.a11y',
		'ui.buttons',
		'ui.icon-set.api.core',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.icon-set.solid',
		'ui.info-helper',
		'ui.notification',
		'ui.progressround',
		'ui.system.dialog',
		'ui.system.menu.vue',
		'ui.system.skeleton.vue',
		'ui.system.tooltip',
		'ui.system.typography',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.pinia',
		'vibecodeconnector.ai-quota-analytics',
		'vibecodeconnector.cowork-admin',
		'vibecodeconnector.embed',
		'vibecodeconnector.open-platform',
	],
    'skip_core' => false,
    'settings' => [
		'isMarketRenamed' => Loader::includeModule('intranet') && Label::isRenamedMarket(),
	],
];
