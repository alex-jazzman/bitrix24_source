<?php

use Bitrix\Disk\Internal\Localization\CultureNumberFormatter;
use Bitrix\Main\Loader;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// Numbers on the page are grouped by the culture of the portal, as the messages of the server are.
$numberThousandsSeparator = Loader::includeModule('disk') ? CultureNumberFormatter::thousandsSeparator() : null;

return [
	'js' => './dist/restrictions-settings.bundle.js',
	'css' => './dist/restrictions-settings.bundle.css',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.sidepanel',
		'ui.a11y',
		'ui.analytics',
		'ui.avatar',
		'ui.buttons',
		'ui.buttons.icons',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.notification',
		'ui.system.alert',
		'ui.system.alert.vue',
		'ui.system.checkbox',
		'ui.system.checkbox.vue',
		'ui.system.chip.vue',
		'ui.system.dialog',
		'ui.system.illustration',
		'ui.system.input.vue',
		'ui.system.skeleton.vue',
		'ui.system.typography',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.avatar',
		'ui.vue3.components.button',
		'ui.vue3.directives.hint',
		'ui.vue3.mixins.loc-mixin',
	],
	'skip_core' => false,
	'settings' => [
		'numberThousandsSeparator' => $numberThousandsSeparator,
	],
];
