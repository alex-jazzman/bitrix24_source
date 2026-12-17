<?php

use Bitrix\Disk\Public\Features\FilesTerminologyFlag;
use Bitrix\Main\Config\Feature;
use Bitrix\Main\Loader;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/internal.bundle.js',
    'css' => './dist/internal.bundle.css',
    'namespace' => 'BX.Disk.DiskPickerInternal',
    'rel' => [
		'main.core',
		'main.core.events',
		'main.date',
		'ui.a11y',
		'ui.cnt',
		'ui.design-tokens',
		'ui.design-tokens.air',
		'ui.icon-set.api.disk',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.icon-set.solid',
		'ui.icons.service',
		'ui.system.input.vue',
		'ui.system.menu.vue',
		'ui.system.skeleton',
		'ui.system.skeleton.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.avatar',
		'ui.vue3.components.button',
		'ui.vue3.components.rich-loc',
		'ui.vue3.pinia',
	],
    'skip_core' => false,
	'settings' => [
		'filesTerminologyEnabled' => Loader::includeModule('disk')
			&& class_exists(FilesTerminologyFlag::class)
			&& Feature::isEnabled(FilesTerminologyFlag::class),
	],
];
