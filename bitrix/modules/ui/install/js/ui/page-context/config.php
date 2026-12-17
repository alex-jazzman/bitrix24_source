<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/page-context.bundle.js',
	'namespace' => 'BX.UI.PageContext',
	'rel' => [
		'main.core',
		'main.core.events',
	],
	'skip_core' => false,
];
