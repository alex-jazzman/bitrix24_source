<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'js' => 'dist/markdown-to-html.bundle.js',
	'rel' => [
		'main.core',
		'ui.bbcode.formatter.html-formatter',
		'ui.markdown.parser',
		'ui.markdown.to-bbcode',
	],
	'skip_core' => false,
];
