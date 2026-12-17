<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/markdown-page.bundle.js',
    'css' => './dist/markdown-page.bundle.css',
    'namespace' => 'BX.Disk.Viewer',
    'rel' => [
		'disk.document-header',
		'disk.viewer.markdown-document',
		'main.core',
		'ui.buttons',
		'ui.design-tokens',
		'ui.dialogs.messagebox',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.loader',
		'ui.system.alert',
	],
    'skip_core' => false,
];
