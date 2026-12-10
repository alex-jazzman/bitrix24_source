<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'script.js',
	'css' => 'style.css',
	'rel' => [
		'main.core',
		'ui.dialogs.messagebox',
		'ui.design-tokens',
		'ui.design-tokens.air',
		'ui.buttons',
		'ui.system.label',
		'main.popup',
		'bizproc.router',
		'ui.system.skeleton',
		'ui.system.alert',
		'ui.system.checkbox',
		'ui.notification',
	],
	'skip_core' => false,
];
