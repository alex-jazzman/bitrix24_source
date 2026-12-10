<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/settings-slider.bundle.js',
	'css' => './dist/settings-slider.bundle.css',
	'rel' => [
		'crm.ai.name-service',
		'crm.ai.slider',
		'crm.notice-popup',
		'main.core',
		'ui.buttons',
		'ui.design-tokens',
		'ui.design-tokens.air',
		'ui.icon-set.api.core',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.notification',
		'ui.system.alert',
		'ui.system.alert.vue',
		'ui.system.input.vue',
		'ui.system.label',
		'ui.system.menu.vue',
		'ui.system.typography',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.vuex',
	],
	'skip_core' => false,
];
