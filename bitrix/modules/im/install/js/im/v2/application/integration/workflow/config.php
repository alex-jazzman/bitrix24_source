<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/workflow.bundle.js',
    'css' => './dist/workflow.bundle.css',
    'rel' => [
		'main.polyfill.core',
		'im.v2.application.core',
		'im.v2.component.animation',
		'im.v2.component.content.elements',
		'im.v2.component.dialog.chat',
		'im.v2.component.elements.loader',
		'im.v2.component.textarea',
		'im.v2.css.classes',
		'im.v2.css.icons',
		'im.v2.css.tokens',
		'im.v2.lib.logger',
		'im.v2.provider.service.chat',
	],
    'skip_core' => true,
];
