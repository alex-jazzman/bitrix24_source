<?php

declare(strict_types=1);

use Bitrix\Bizproc\Public\Activity\BaseComplexActivity;
use Bitrix\Bizproc\Public\Activity\Interface\FixedDocumentComplexActivity;
use Bitrix\Bizproc\Public\Activity\Interface\NodeFilterMetadataProvider;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Note\Internal\Integration\Bizproc\Document\NoteDocument;
use Bitrix\Note\Internal\Integration\Bizproc\NodeFilter\FilterFields;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// Declaring the class on a kernel without its parent, trait or interface is a fatal error nothing can
// catch, so the file declares nothing there. The description names the same supports and keeps the
// node out of the catalog, so the runtime has no reason to ask for this class.
if (
	!class_exists(BaseComplexActivity::class)
	|| !interface_exists(FixedDocumentComplexActivity::class)
	|| !interface_exists(NodeFilterMetadataProvider::class)
)
{
	return;
}

// The runtime includes this file without loading the module it came from, and the namespace of the module
// is registered only by loading it. A class constant of `note` touched before that raises `Error`, which
// nothing in the engine catches — the whole request dies. Loading it here is also what makes the designer
// work: it asks the node about its document type in requests that never touch the module themselves. And
// the early return is for the portal that removed the module: this directory survives removal.
if (!Loader::includeModule('note'))
{
	return;
}

/**
 * The host node of the knowledge base: the place a template gets a document to work with, and
 * the only place the two actions of the module live.
 *
 * Both halves are required and give different things. The base class brings the service properties of a
 * node and the white list of children; the interface fixes the document type — read by the platform from
 * the implementation, not from the description, so declaring it there alone would not work. Without a
 * fixed type the document selector loses the check of module membership, and both the action catalog and
 * the parameter form are computed against the type of the template being edited — the virtual one, which
 * names no real document at all.
 *
 * `executeWithPayload()` is deliberately not declared: the composite behaviour is inherited transitively,
 * and declaring the method would enter this node into the execution inventory of the platform.
 */
class CBPNoteComplexActivity extends BaseComplexActivity
	implements FixedDocumentComplexActivity, NodeFilterMetadataProvider
{
	private const NODE_FILTER_ENTITY_KEY = 'DOCUMENT';

	public static function getDocumentTypeForNodeAction(): array
	{
		return NoteDocument::complexDocumentType();
	}

	public static function getNodeFilterMetadata(
		array $contextDocumentType,
		bool $onlyDynamicEntities = false,
	): array
	{
		Loc::loadMessages(__FILE__);

		$documentType = static::getDocumentTypeForNodeAction();

		return [
			'entityTypeOptions' => [
				self::NODE_FILTER_ENTITY_KEY => (string)Loc::getMessage(
					'NOTE_COMPLEX_ACTIVITY_NODE_FILTER_ENTITY_DOCUMENT',
				),
			],
			'filterFieldsMap' => [
				self::NODE_FILTER_ENTITY_KEY => FilterFields::forDocumentType($documentType),
			],
			'documentTypeMap' => [
				self::NODE_FILTER_ENTITY_KEY => $documentType,
			],
		];
	}
}
