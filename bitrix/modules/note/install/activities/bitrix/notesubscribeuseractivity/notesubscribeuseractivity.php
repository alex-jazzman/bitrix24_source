<?php

declare(strict_types=1);

use Bitrix\Bizproc\Activity\BaseActivity;
use Bitrix\Bizproc\Activity\Mixins\TargetDocumentResolverTrait;
use Bitrix\Bizproc\Activity\PropertiesDialog;
use Bitrix\Bizproc\FieldType;
use Bitrix\Main\Error;
use Bitrix\Main\ErrorCollection;
use Bitrix\Main\Loader;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\SystemException;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Integration\Bizproc\Document\NoteDocument;
use Bitrix\Note\Internal\Model\SubscriptionTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Service\License\LicenseService;
use Bitrix\Note\Internal\Service\RecycleBin\RecycleBinFilter;
use Bitrix\Note\Public\Command\SetSubscriptionCommand;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// Declaring the class on a kernel without its parent, trait or interface is a fatal error nothing can
// catch, so the file declares nothing there. The description names the same supports and keeps the
// node out of the catalog, so the runtime has no reason to ask for this class.
if (
	!class_exists(BaseActivity::class)
	|| !trait_exists(TargetDocumentResolverTrait::class)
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

Loc::loadMessages(__FILE__);

/**
 * Subscribes employees to a knowledge base document from inside the host node.
 *
 * One write per employee: the notification mode. The node used to star the document first, because a
 * subscription could not be written without a favourite row behind it; that condition is gone, and with
 * it the second write — subscribing an employee no longer puts anything into their favourites list.
 *
 * An employee without the right to view the document is skipped rather than subscribed. That is not a
 * rights check used as permission — rights are not checked in processes — but a check of whether the
 * operation means anything: a row nobody can see produces not a single notification, because delivery is
 * re-derived from the access of the reader at the moment of reading.
 *
 * @property-write string|array Document
 * @property-write array Users
 * @property-write string Mode
 */
class CBPNoteSubscribeUserActivity extends BaseActivity implements IBPConfigurableActivity
{
	use TargetDocumentResolverTrait;

	protected static $requiredModules = ['note'];

	private const PARAM_DOCUMENT = 'Document';
	private const PARAM_USERS = 'Users';
	private const PARAM_MODE = 'Mode';

	public function __construct($name)
	{
		parent::__construct($name);

		$this->arProperties = [
			'Title' => '',
			self::PARAM_DOCUMENT => null,
			self::PARAM_USERS => null,
			self::PARAM_MODE => SubscriptionTable::MODE_SELF,
		];

		$this->setPropertiesTypes([
			self::PARAM_USERS => ['Type' => FieldType::USER, 'Multiple' => true],
			self::PARAM_MODE => ['Type' => FieldType::STRING],
		]);
	}

	public static function getPropertiesMap(array $documentType, array $context = []): array
	{
		return [
			self::PARAM_USERS => [
				'Name' => Loc::getMessage('NOTE_SUBSCRIBE_USER_ACTIVITY_PROPERTY_USERS') ?? '',
				'FieldName' => self::PARAM_USERS,
				'Type' => FieldType::USER,
				'Multiple' => true,
				'Required' => true,
			],
			self::PARAM_MODE => [
				'Name' => Loc::getMessage('NOTE_SUBSCRIBE_USER_ACTIVITY_PROPERTY_MODE') ?? '',
				'FieldName' => self::PARAM_MODE,
				'Type' => FieldType::SELECT,
				'Required' => true,
				'Default' => SubscriptionTable::MODE_SELF,
				'Options' => [
					// Only two modes make sense for a document: this one, or this one with everything
					// nested under it. "The whole knowledge base" belongs to a collection, and a mute is
					// a negative override — subscribing someone to it is meaningless.
					SubscriptionTable::MODE_SELF =>
						Loc::getMessage('NOTE_SUBSCRIBE_USER_ACTIVITY_MODE_SELF') ?? '',
					SubscriptionTable::MODE_SUBTREE =>
						Loc::getMessage('NOTE_SUBSCRIBE_USER_ACTIVITY_MODE_SUBTREE') ?? '',
				],
			],
		];
	}

	/**
	 * The same map on the surface that SAVES the step. The unified panel draws the controls from
	 * getPropertiesMap(), but the save path reads this method, and the inherited one answers with an empty
	 * map: without the override the whole settings set of the step is replaced with an empty one on every
	 * save — silently, and the step then refuses every run for want of employees.
	 */
	public static function getPropertiesDialogMap(?PropertiesDialog $dialog = null): array
	{
		return static::getPropertiesMap($dialog?->getDocumentType() ?? []);
	}

	protected function internalExecute(): ErrorCollection
	{
		$errors = parent::internalExecute();

		if ((new LicenseService())->isAccessBlocked())
		{
			return $this->fail($errors, 'NOTE_UNAVAILABLE');
		}

		$documentId = $this->resolveTargetDocumentId();
		// is_numeric before the cast, unlike the neighbours: a bare cast reads a word as 0, a list and a
		// truth as 1, and '12abc' as 12 - each of them a document somebody really has. A fraction is a
		// number and passes: '12.9' names document 12, which is the reading this branch settled on.
		$id = is_numeric($documentId[2] ?? null) ? (int)$documentId[2] : 0;
		if (($documentId[0] ?? null) !== NoteDocument::MODULE_ID || $id <= 0)
		{
			return $this->fail($errors, 'DOCUMENT_NOT_SUITABLE');
		}

		$document = (new DocumentRepository())->getMetaById($id, ['ID', 'COLLECTION_ID', 'IS_MAIN'], false);
		if ($document === null)
		{
			return $this->fail($errors, 'DOCUMENT_NOT_FOUND');
		}

		if ($document->getIsMain())
		{
			return $this->fail($errors, 'MAIN_DOCUMENT');
		}

		if ((new RecycleBinFilter())->isInRecycleBin($id))
		{
			return $this->fail($errors, 'DOCUMENT_IN_RECYCLE_BIN');
		}

		$users = $this->extractUserIds();
		if ($users === [])
		{
			return $this->fail($errors, 'NO_USERS_GIVEN');
		}

		$collectionId = (int)$document->getCollectionId();
		$mode = $this->resolveMode();

		$subscribed = [];
		$noAccess = [];
		$failed = [];

		foreach ($users as $userId)
		{
			if (!DocumentAccessService::userHasLevel($id, $collectionId, $userId, DocumentAccessService::LEVEL_VIEW))
			{
				$noAccess[] = $userId;

				continue;
			}

			try
			{
				$this->subscribe($userId, $id, $mode)->run();
			}
			catch (\RuntimeException | SystemException)
			{
				// Concurrent failures only: a lost row lock, a row that a competing insert of the same
				// object won. Not a refusal by access.
				$failed[] = $userId;

				continue;
			}

			$subscribed[] = $userId;
		}

		if ($noAccess !== [])
		{
			$this->writeToTrackingService(
				(string)Loc::getMessage(
					'NOTE_SUBSCRIBE_USER_ACTIVITY_SKIPPED_NO_ACCESS',
					['#USERS#' => implode(', ', $noAccess)],
				),
			);
		}

		if ($failed !== [])
		{
			$this->writeToTrackingService(
				(string)Loc::getMessage(
					'NOTE_SUBSCRIBE_USER_ACTIVITY_SKIPPED_FAILED',
					['#USERS#' => implode(', ', $failed)],
				),
			);
		}

		if ($subscribed === [])
		{
			// Not a refusal of the step, and deliberately so. Every employee was left out by a decision of
			// its own, each already named in the log above, and a refusal here would land in the collection
			// of errors — which the base class answers with Cancelled. A cancelled action stops the flow
			// from following its outgoing link, so the actions placed after this one in the node would be
			// skipped because a team changed or because one row lock was lost. The reason still reaches the
			// process log, through the error channel rather than as an error of the step.
			$this->logError((string)Loc::getMessage('NOTE_SUBSCRIBE_USER_ACTIVITY_ERROR_NOBODY_SUBSCRIBED'));
		}

		return $errors;
	}

	/**
	 * The write command is handed out by name rather than built in place. The concurrent failure it is
	 * wrapped against — a lost row lock, an insert a competitor won — cannot be arranged from outside
	 * within one process, and the branch that catches it decides what the person reading the process log
	 * is told. A seam is the only way that branch is ever executed by a test.
	 */
	protected function subscribe(int $userId, int $documentId, string $mode): SetSubscriptionCommand
	{
		return new SetSubscriptionCommand($userId, SubscriptionTable::SCOPE_DOCUMENT, $documentId, $mode);
	}

	/** The base class asks the node where it lives: the language file of the class is loaded from here. */
	protected static function getFileName(): string
	{
		return __FILE__;
	}

	/**
	 * @return list<int>
	 */
	private function extractUserIds(): array
	{
		// "Nobody named" is answered here rather than by the platform: extraction reads the document
		// through the document service to resolve expressions, and there is nothing to resolve.
		if (\CBPHelper::isEmptyValue($this->{self::PARAM_USERS}))
		{
			return [];
		}

		$extracted = \CBPHelper::extractUsers($this->{self::PARAM_USERS}, $this->getDocumentId());
		if (!is_array($extracted))
		{
			return [];
		}

		$users = [];
		foreach ($extracted as $userId)
		{
			$userId = (int)$userId;
			if ($userId > 0 && !in_array($userId, $users, true))
			{
				$users[] = $userId;
			}
		}

		return $users;
	}

	private function resolveMode(): string
	{
		// stringify(), not a cast: the property carries a runtime value, and an array in it would make a
		// plain cast raise "Array to string conversion" before it collapses to the default.
		$mode = \CBPHelper::stringify($this->{self::PARAM_MODE});

		return $mode === SubscriptionTable::MODE_SUBTREE
			? SubscriptionTable::MODE_SUBTREE
			: SubscriptionTable::MODE_SELF
		;
	}

	/**
	 * Phrase keys are spelled out rather than glued from the reason: a key built at runtime cannot be
	 * found by search, and a phrase missing from the language file would show up as an empty message.
	 */
	private function fail(ErrorCollection $errors, string $reason): ErrorCollection
	{
		$phrase = match ($reason)
		{
			'NOTE_UNAVAILABLE' => 'NOTE_SUBSCRIBE_USER_ACTIVITY_ERROR_NOTE_UNAVAILABLE',
			'DOCUMENT_NOT_SUITABLE' => 'NOTE_SUBSCRIBE_USER_ACTIVITY_ERROR_DOCUMENT_NOT_SUITABLE',
			'DOCUMENT_NOT_FOUND' => 'NOTE_SUBSCRIBE_USER_ACTIVITY_ERROR_DOCUMENT_NOT_FOUND',
			'MAIN_DOCUMENT' => 'NOTE_SUBSCRIBE_USER_ACTIVITY_ERROR_MAIN_DOCUMENT',
			'DOCUMENT_IN_RECYCLE_BIN' => 'NOTE_SUBSCRIBE_USER_ACTIVITY_ERROR_DOCUMENT_IN_RECYCLE_BIN',
			'NO_USERS_GIVEN' => 'NOTE_SUBSCRIBE_USER_ACTIVITY_ERROR_NO_USERS_GIVEN',
			// Without this arm an unlisted reason raises \UnhandledMatchError, and that is an \Error:
			// neither the base class nor the engine catches it, so the whole request would die where a
			// refusal in the log was meant to happen.
			default => 'NOTE_SUBSCRIBE_USER_ACTIVITY_ERROR_UNEXPECTED',
		};

		$errors->setError(new Error((string)Loc::getMessage($phrase), $reason));

		return $errors;
	}
}
