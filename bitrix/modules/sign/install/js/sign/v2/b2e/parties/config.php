<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/parties.bundle.css',
	'js' => 'dist/parties.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'sign.type',
		'sign.v2.api',
		'sign.v2.b2e.company-selector',
		'sign.v2.b2e.document-validation',
		'sign.v2.b2e.representative-selector',
		'sign.v2.b2e.responsible-party',
		'sign.v2.b2e.signing-method-selector',
		'sign.v2.helper',
		'sign.v2.sign-settings',
		'ui.system.alert',
	],
	'skip_core' => false,
	'settings' => [
		'currentUserId' => \Bitrix\Main\Engine\CurrentUser::get()->getId(),
	]
];
