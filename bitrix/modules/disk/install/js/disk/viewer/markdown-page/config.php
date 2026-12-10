<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/markdown-page.bundle.js',
    'css' => './dist/markdown-page.bundle.css',
    'rel' => [
		'disk.document-header',
		'disk.viewer.markdown-document',
		'main.core',
		'ui.buttons',
		'ui.design-tokens',
		'ui.dialogs.messagebox',
		'ui.loader',
		'ui.system.alert',
	],
    'skip_core' => false,
];
