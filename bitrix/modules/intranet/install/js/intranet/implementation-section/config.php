<?php

use Bitrix\Intranet\CurrentUser;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/implementation-section.bundle.js',
	'css' => './dist/implementation-section.bundle.css',
	'namespace' => 'BX.Intranet',
	'rel' => [
		'intranet.implementation-section.format',
		'main.core',
		'main.core.events',
		'main.popup',
		'main.sidepanel',
		'pull.client',
		'ui.a11y',
		'ui.icon-set.actions',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.system.chip.vue',
		'ui.system.menu.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.mixins.loc-mixin',
		'ui.vue3.pinia',
	],
	'skip_core' => false,
	'settings' => [
		'isCurrentUserAdmin' => CurrentUser::get()->isAdmin(),
		'currentUser' => [
			'id' => (int)CurrentUser::get()->getId(),
			'name' => (string)CurrentUser::get()->getFirstName(),
		],
	],
];
