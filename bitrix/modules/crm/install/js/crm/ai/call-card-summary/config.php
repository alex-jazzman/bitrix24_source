<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/call-card-summary.bundle.js',
	'css' => './dist/call-card-summary.bundle.css',
	'rel' => [
		'crm.ai.summary-sub-section',
		'im.v2.lib.desktop-api',
		'im.v2.lib.phone',
		'main.core',
		'main.core.events',
		'pull.client',
		'ui.a11y',
		'ui.analytics',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.loader',
		'ui.notification',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.mixins.loc-mixin',
	],
	'skip_core' => false,
];
