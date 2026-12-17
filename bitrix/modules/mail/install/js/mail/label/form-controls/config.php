<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/form-controls.bundle.js',
    'css' => './dist/form-controls.bundle.css',
    'rel' => [
		'mail.label.core',
		'main.core',
		'main.popup',
		'ui.a11y',
		'ui.buttons',
		'ui.icon-set.api.core',
		'ui.icon-set.outline',
		'ui.system.checkbox',
		'ui.system.input',
		'ui.system.menu',
	],
    'skip_core' => false,
];
