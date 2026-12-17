<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/bitrix-gpt-agent-promo.bundle.css',
	'js' => 'dist/bitrix-gpt-agent-promo.bundle.js',
	'rel' => [
		'im.v2.component.elements.popup',
		'im.v2.const',
		'im.v2.lib.analytics',
		'im.v2.lib.promo',
		'main.core',
		'main.core.events',
		'ui.system.typography.vue',
		'ui.vue3',
	],
	'skip_core' => false,
];
