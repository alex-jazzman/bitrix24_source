<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/vue.bundle.js',
	'namespace' => 'BX.UI.System.WhatsNew.Vue',
	'rel' => [
		'main.polyfill.core',
		'ui.system.popups.whats-new',
		'ui.vue3',
	],
	'skip_core' => true,
];
