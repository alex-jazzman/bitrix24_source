<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/layout-form.bundle.css',
	'js' => 'dist/layout-form.bundle.js',
	'namespace' => 'BX.UI',
	'rel' => [
		'main.core',
		'main.core.events',
		'ui.design-tokens',
		'ui.forms',
	],
	'skip_core' => false,
];
