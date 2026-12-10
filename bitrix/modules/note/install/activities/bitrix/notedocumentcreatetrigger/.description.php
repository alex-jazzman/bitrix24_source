<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// The description is read on portals whose kernel may be older than this code, so every support it
// touches is named here and the file declares nothing at all when one of them is missing. Without this
// the node catalog either loses the node silently or dies on an old kernel.
if (
	!class_exists(\Bitrix\Bizproc\Activity\ActivityDescription::class)
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityType')
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityGroup')
	|| !enum_exists('\Bitrix\Bizproc\Activity\Enum\ActivityColorIndex')
	|| !class_exists(\Bitrix\Bizproc\FieldType::class)
	|| !enum_exists('\Bitrix\Ui\Public\Enum\IconSet\Outline')
	|| !class_exists(\Bitrix\Bizproc\Activity\BaseTrigger::class)
	|| !trait_exists(\Bitrix\Bizproc\Public\Activity\ReturnDocumentTrait::class)
)
{
	return;
}

use Bitrix\Bizproc\Activity\ActivityDescription;
use Bitrix\Bizproc\Activity\Enum\ActivityColorIndex;
use Bitrix\Bizproc\Activity\Enum\ActivityGroup;
use Bitrix\Bizproc\Activity\Enum\ActivityType;
use Bitrix\Bizproc\FieldType;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Note\Internal\Integration\Bizproc\Document\NoteDocument;
use Bitrix\Ui\Public\Enum\IconSet\Outline;

// Asked once and used throughout: the document return, the test run source and the exclusion of the
// node all need the module. Without the module loaded the class of the document is not there to ask.
$isNoteAvailable = Loader::includeModule('note');

$arActivityDescription =
	(new ActivityDescription(
		(string)Loc::getMessage('NOTE_DOCUMENT_CREATE_TRIGGER_NAME'),
		(string)Loc::getMessage('NOTE_DOCUMENT_CREATE_TRIGGER_DESCR'),
		[ActivityType::TRIGGER->value],
	))
		->setClass('NoteDocumentCreateTrigger')
		->setGroups([ActivityGroup::STARTER->value])
		->setReturn([
			'ReturnDocument' => [
				'Name' => (string)Loc::getMessage('NOTE_DOCUMENT_CREATE_TRIGGER_RETURN_DOCUMENT'),
				'Type' => FieldType::DOCUMENT,
				// Which document this is, for the designer: the type above is the same for every document
				// return and names no entity, so the fields of the document are expanded out of this one.
				'Default' => $isNoteAvailable ? NoteDocument::complexDocumentType() : null,
			],
			'EventDate' => [
				'Name' => (string)Loc::getMessage('NOTE_DOCUMENT_CREATE_TRIGGER_RETURN_EVENT_DATE'),
				'Type' => FieldType::DATETIME,
			],
			'CreatedBy' => [
				'Name' => (string)Loc::getMessage('NOTE_DOCUMENT_CREATE_TRIGGER_RETURN_CREATEDBY'),
				'Type' => FieldType::USER,
			],
		])
		// The document return is also marked as an additional result, the way the file-created trigger of
		// Disk does it and as TRG-01 asks. For this node the marker is inert: the runtime expands an
		// additional result out of a saved property of the node, and this node writes none — the type of
		// the return comes from the static declaration above.
		->setAdditionalResult(['Return'])
		->setIcon(Outline::KNOWLEDGE_BASE->name)
		->setColorIndex(ActivityColorIndex::BLUE->value)
		// Hiding the node when the module is absent is our own decision, not a platform convention: the
		// node is useless without the knowledge base, and there is no update dependency to lean on.
		->setExcluded(!$isNoteAvailable)
		->set('TEST_RUN_DOCUMENT', $isNoteAvailable ? NoteDocument::getTestRunDeclaration() : null)
		->toArray()
;
