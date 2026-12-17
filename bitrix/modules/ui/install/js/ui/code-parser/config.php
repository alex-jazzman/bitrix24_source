<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/code-parser.bundle.js',
	'namespace' => 'BX.UI.CodeParser',
	'rel' => [
		'main.core',
	],
	'skip_core' => false,
];
