<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/diagram.bundle.js',
	'rel' => [
		'main.core',
		'note.ui.theme-context',
		'ui.mermaid',
	],
	'skip_core' => false,
];
