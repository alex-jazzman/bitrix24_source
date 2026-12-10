<?php

return [
	'controllers' => [
		'value' => [
			'defaultNamespace' => '\\Bitrix\\Note\\Controller',
			'namespaces' => [
				'\\Bitrix\\Note\\Infrastructure\\Controller' => 'infrastructure',
				// The public circuit of a visitor: its own base controller with its own set of
				// pre-filters, and no Authentication among them. Removing this line turns the whole
				// public circuit off.
				'\\Bitrix\\Note\\Infrastructure\\ExternalAccess\\Controller' => 'external',
			],
		],
		'readonly' => true,
	],
	'rest' => [
		'value' => [
			'defaultNamespace' => '\\Bitrix\\Note\\Infrastructure\\Rest\\V3\\Controller',
			'documentation' => [
				'methods' => [
					'note.collection.list' => \Bitrix\Note\Infrastructure\Rest\V3\Documentation\CollectionListMethodProvider::class,
					'note.document.get' => \Bitrix\Note\Infrastructure\Rest\V3\Documentation\DocumentGetMethodProvider::class,
					'note.document.list' => \Bitrix\Note\Infrastructure\Rest\V3\Documentation\DocumentListMethodProvider::class,
					'note.document.search.list' => \Bitrix\Note\Infrastructure\Rest\V3\Documentation\DocumentSearchListMethodProvider::class,
					'note.document.tree.list' => \Bitrix\Note\Infrastructure\Rest\V3\Documentation\DocumentTreeListMethodProvider::class,
					'note.file.list' => \Bitrix\Note\Infrastructure\Rest\V3\Documentation\FileListMethodProvider::class,
				],
				'schemas' => [
					// Key must equal DocumentTreeItemDto's public type name (TypeAliasRegistry):
					// first two namespace parts + short class name, lowercased.
					'bitrix.note.documenttreeitemdto' => \Bitrix\Note\Infrastructure\Rest\V3\Documentation\DocumentTreeNodeSchemaProvider::class,
				],
			],
		],
	],
	'accessRightsV2' => [
		'value' => [
			'access' => '\\Bitrix\\Note\\Internal\\Access\\Permission\\Permission',
		],
	],
	'ui.uploader' => [
		'value' => [
			'allowUseControllers' => true,
		],
		'readonly' => true,
	],
	'services' => [
		'value' => [
			// Access request passes: Internal knows the schedulers by these ids and interfaces only,
			// which agent carries each pass is decided here.
			'note.accessRequest.notifyScheduler' => [
				'constructor' => static fn()
					=> new \Bitrix\Note\Infrastructure\Agent\Access\AccessRequestAgentScheduler(
						\Bitrix\Note\Infrastructure\Agent\Access\AccessRequestNotifyAgent::class,
					),
			],
			'note.accessRequest.cleanupScheduler' => [
				'constructor' => static fn()
					=> new \Bitrix\Note\Infrastructure\Agent\Access\AccessRequestAgentScheduler(
						\Bitrix\Note\Infrastructure\Agent\Access\AccessRequestNotificationCleanupAgent::class,
					),
			],
			\Bitrix\Note\Internal\Service\Access\AccessRequestConfirmRetryTaskScheduler::class => [
				'className' => \Bitrix\Note\Infrastructure\Agent\Access\AccessRequestConfirmRetryScheduler::class,
			],
		],
		'readonly' => true,
	],
	'ui.entity-selector' => [
		'value' => [
			'entities' => [
				[
					'entityId' => 'note-user',
					'provider' => [
						'moduleId' => 'note',
						'className' => '\\Bitrix\\Note\\Internal\\Integration\\UI\\EntitySelector\\UserProvider',
					],
				],
				[
					'entityId' => 'note-collection',
					'provider' => [
						'moduleId' => 'note',
						'className' => '\\Bitrix\\Note\\Internal\\Integration\\UI\\EntitySelector\\CollectionProvider',
					],
				],
				[
					'entityId' => 'note-document',
					'provider' => [
						'moduleId' => 'note',
						'className' => '\\Bitrix\\Note\\Internal\\Integration\\UI\\EntitySelector\\DocumentProvider',
					],
				],
				[
					'entityId' => 'note-disk-folder',
					'provider' => [
						'moduleId' => 'note',
						'className' => '\\Bitrix\\Note\\Internal\\Integration\\UI\\EntitySelector\\DiskFolderProvider',
					],
				],
			],
		],
		'readonly' => true,
	],
];
