<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/phone-call.bundle.css',
	'js' => 'dist/phone-call.bundle.js',
	'rel' => [
		'intranet.login.otp-auth',
		'intranet.phone-confirmation',
		'main.core',
		'main.qrcode',
		'ui.a11y',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.system.alert',
		'ui.system.alert.vue',
		'ui.system.typography.vue',
		'ui.type',
		'ui.vue3.components.button',
	],
	'skip_core' => false,
];
