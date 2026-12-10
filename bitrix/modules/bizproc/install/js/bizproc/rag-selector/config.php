<?php

use Bitrix\Bizproc\Internal\Integration\Rag\Service\NoteCollectionService;
use Bitrix\Bizproc\Internal\Integration\Rag\Service\RagService;
use Bitrix\Main\DI\ServiceLocator;
use Bitrix\Main\Loader;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

$settings = [];
if (
	Loader::includeModule('bizproc')
	&& ServiceLocator::getInstance()->get(RagService::class)
)
{
	$service = ServiceLocator::getInstance()->get(RagService::class);
	$settings = [
		'isAvailable' => $service->isAvailable(),
		'isNoteAvailable' => $service->isSourceSyncAvailable() && (new NoteCollectionService())->isAvailable(),
		'maxFilesCount' => $service->getMaxFilesCount(),
		'maxFileSize' => $service->getMaxFileSize(),
		'acceptedFileTypes' => $service->getAcceptedFileTypes(),
		'maxBasesCountPerField' => $service->getMaxBasesCountPerField(),
	];
}

return [
	'css' => 'dist/rag-selector.bundle.css',
	'js' => 'dist/rag-selector.bundle.js',
	'rel' => [
		'main.core',
		'main.core.events',
		'ui.alerts',
		'ui.dialogs.messagebox',
		'ui.forms',
		'ui.icon-set.api.core',
		'ui.icon-set.api.vue',
		'ui.layout-form',
		'ui.system.radiobutton',
		'ui.uploader.core',
		'ui.uploader.tile-widget',
		'ui.vue3',
		'ui.vue3.components.button',
	],
	'skip_core' => false,
	'settings' => $settings,
];
