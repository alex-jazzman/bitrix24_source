<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => './dist/markdown-formatter.bundle.js',
	'rel' => [
		'main.core',
		'ui.bbcode.formatter',
		'ui.bbcode.model',
		'ui.bbcode.parser',
		'ui.link-parser',
	],
	'skip_core' => false,
];
