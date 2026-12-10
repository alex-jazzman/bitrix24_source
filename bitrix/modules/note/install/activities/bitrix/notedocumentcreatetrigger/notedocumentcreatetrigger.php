<?php

declare(strict_types=1);

use Bitrix\Bizproc\Activity\BaseTrigger;
use Bitrix\Bizproc\Activity\Trigger\TriggerParameters;
use Bitrix\Bizproc\FieldType;
use Bitrix\Bizproc\Public\Activity\ReturnDocumentTrait;
use Bitrix\Bizproc\Result;
use Bitrix\Main\Loader;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Integration\Bizproc\Document\NoteDocument;
use Bitrix\Note\Internal\Integration\Bizproc\NoteDocumentCreateTrigger;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// Declaring the class on a kernel without its parent, trait or interface is a fatal error nothing can
// catch, so the file declares nothing there. The description names the same supports and keeps the
// node out of the catalog, so the runtime has no reason to ask for this class.
if (
	!class_exists(BaseTrigger::class)
	|| !trait_exists(ReturnDocumentTrait::class)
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
 * Starts a process when a knowledge base document is created.
 *
 * The class name without the CBP prefix is the code the platform writes into the trigger-to-template
 * binding, so it is kept equal to {@see NoteDocumentCreateTrigger::CODE} — the contract both sides of the
 * node read instead of spelling the strings twice.
 */
class CBPNoteDocumentCreateTrigger extends BaseTrigger
{
	use ReturnDocumentTrait;

	// This node has no language file of its own, and the changeset of its SDD lists one: the deviation is
	// deliberate. The platform loads `lang/{LANG}/<code>.php` itself before including this file, so such a
	// file is read — but this class quotes no phrase at all. The caption of the document return comes from
	// the platform trait, the names of the other returns from the description, and the condition of the
	// start has no text because the node accepts every event. A file kept for the sake of the changeset
	// would hold phrases nobody asks for, and they would rot there unnoticed.

	// The returns are named by the event payload they carry: one contract class, read by the dispatcher
	// and by the node, instead of the same strings spelled on both sides.
	private const RETURN_EVENT_DATE = NoteDocumentCreateTrigger::FIELD_EVENT_DATE;
	private const RETURN_CREATED_BY = NoteDocumentCreateTrigger::FIELD_CREATED_BY;

	public function __construct($name)
	{
		parent::__construct($name);

		$this->arProperties[static::getReturnDocumentFieldName()] = null;
		$this->arProperties[self::RETURN_EVENT_DATE] = null;
		$this->arProperties[self::RETURN_CREATED_BY] = null;

		$this->setPropertiesTypes([
			self::RETURN_EVENT_DATE => ['Type' => FieldType::DATETIME],
			self::RETURN_CREATED_BY => ['Type' => FieldType::USER],
		]);
	}

	/**
	 * The standard trait occupies execute() entirely and publishes the document alone, so the node writes
	 * its own and fills the remaining returns itself.
	 */
	public function execute(): int
	{
		$eventData = $this->getEventData();

		$document = $eventData[NoteDocumentCreateTrigger::FIELD_DOCUMENT] ?? null;
		$document = is_array($document) ? $document : null;
		$this->setProperties([static::getReturnDocumentFieldName() => $document]);
		$this->setPropertiesTypes(static::buildReturnDocumentProperties($document));

		$this->{self::RETURN_EVENT_DATE} = self::toDateTime(
			$eventData[NoteDocumentCreateTrigger::FIELD_EVENT_DATE] ?? null,
		);

		$createdBy = self::toUserId($eventData[NoteDocumentCreateTrigger::FIELD_CREATED_BY] ?? null);
		$this->{self::RETURN_CREATED_BY} = $createdBy === null ? null : 'user_' . $createdBy;

		return CBPActivityExecutionStatus::Closed;
	}

	/**
	 * The node has no settings of its own: the start filter is the node condition the unified panel
	 * adds. Implementing the method is still part of the trigger contract.
	 */
	public function checkApplyRules(array $rules, TriggerParameters $parameters): Result
	{
		return Result::createOk();
	}

	protected static function getModuleId(): ?string
	{
		return NoteDocument::MODULE_ID;
	}

	/**
	 * Without this override the base class hands out the pseudo document, and that value goes into the
	 * binding row: selecting bindings by the knowledge base document type would never find this trigger,
	 * and the condition block would read the fields of another document.
	 */
	protected function getDocumentComplexType(): array
	{
		return NoteDocument::complexDocumentType();
	}

	/**
	 * A new pass of a loop must not hand out the returns of the previous one. BaseTrigger keeps a single
	 * property store, so writing arProperties is the whole reset.
	 */
	protected function reInitialize()
	{
		parent::reInitialize();

		$this->setProperties([
			static::getReturnDocumentFieldName() => null,
			self::RETURN_EVENT_DATE => null,
			self::RETURN_CREATED_BY => null,
		]);
	}

	/**
	 * The actor as an identifier, or null when the payload does not hold one. A bare cast to int is not
	 * an option here: it reads a list as 1 and a truth as 1, and user 1 is the portal administrator — the
	 * event would be attributed to a person who had nothing to do with it.
	 *
	 * What the guard lets through is then read as a number, fraction and all: '7951.9' names user 7951,
	 * the same whole-part reading a number is given elsewhere in this node. A negative one and zero name
	 * nobody.
	 */
	private static function toUserId(mixed $value): ?int
	{
		if (!is_numeric($value))
		{
			return null;
		}

		$userId = (int)$value;

		return $userId > 0 ? $userId : null;
	}

	private static function toDateTime(mixed $value): ?DateTime
	{
		// CBPHelper reads every form a handler may send, including the serialized bizproc datetime whose
		// trailing offset a plain DateTime constructor would drop.
		$timestamp = CBPHelper::makeTimestamp($value);

		return $timestamp > 0 ? DateTime::createFromTimestamp($timestamp) : null;
	}
}
