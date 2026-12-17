<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/link-parser.bundle.js',
	'namespace' => 'BX.UI.LinkParser',
	'rel' => [
		'main.core',
		'ui.text-parser',
	],
	'skip_core' => false,
];
