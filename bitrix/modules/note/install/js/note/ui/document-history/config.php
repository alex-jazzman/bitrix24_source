<?php

use Bitrix\Main\Loader;
use Bitrix\Note\Internal\Configuration;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/document-history.bundle.js',
	'css' => './dist/document-history.bundle.css',
	'rel' => [
		'main.core',
		'main.core.events',
		'main.date',
		'note.client',
		'note.ui.avatar-stack',
		'note.ui.backlinks',
		'note.ui.loader',
		'note.ui.notify',
		'note.ui.popover-position',
		'pull.client',
		'ui.a11y',
		'ui.cnt',
		'ui.hint',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.icon-set.solid',
		'ui.notification',
		'ui.switcher',
		'ui.system.checkbox',
		'ui.system.checkbox.vue',
		'ui.system.chip.vue',
		'ui.system.illustration',
		'ui.system.illustration.vue',
		'ui.system.label',
		'ui.system.label.vue',
		'ui.system.radiobutton',
		'ui.system.radiobutton.vue',
		'ui.system.tooltip',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.components.counter',
		'ui.vue3.components.switcher',
	],
	'skip_core' => false,
	'settings' => [
		'versionTtlDays' => Loader::includeModule('note') ? Configuration::getVersionTtl() : 0,
	],
];
