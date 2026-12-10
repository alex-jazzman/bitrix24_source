<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/otp.bundle.css',
	'js' => 'dist/otp.bundle.js',
	'rel' => [
		'intranet.login.otp-auth.messenger-confirm',
		'intranet.phone-confirmation',
		'main.core',
		'main.loader',
		'pull.client',
		'ui.analytics',
		'ui.icon-set.api.core',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.system.alert',
		'ui.system.alert.vue',
		'ui.system.typography.vue',
		'ui.vue3',
		'ui.vue3.components.button',
		'ui.vue3.pinia',
	],
	'skip_core' => false,
];
