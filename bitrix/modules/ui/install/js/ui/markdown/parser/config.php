<?
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

return [
	'css' => 'dist/markdown-parser.bundle.css',
	'js' => 'dist/markdown-parser.bundle.js',
	'namespace' => 'BX.UI.Markdown.Parser',
	'rel' => [
		'main.core',
	],
	'skip_core' => false,
];
