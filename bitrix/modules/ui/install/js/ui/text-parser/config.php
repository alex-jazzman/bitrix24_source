<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/text-parser.bundle.js',
	'namespace' => 'BX.UI.TextParser',
	'rel' => [
		'main.core',
	],
	'skip_core' => false,
];
