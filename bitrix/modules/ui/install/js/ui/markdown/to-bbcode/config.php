<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/markdown-to-bbcode.bundle.css',
	'js' => 'dist/markdown-to-bbcode.bundle.js',
	'rel' => [
		'main.core',
		'ui.bbcode.model',
		'ui.bbcode.parser',
		'ui.link-parser',
		'ui.markdown.parser',
	],
	'skip_core' => false,
];
