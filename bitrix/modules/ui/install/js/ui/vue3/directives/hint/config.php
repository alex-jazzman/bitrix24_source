<?php
if (!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/hint.bundle.js',
	'namespace' => 'BX.Vue3.Directives',
	'rel' => [
		'main.core',
		'main.popup',
		'ui.hint',
	],
	'skip_core' => false,
];
