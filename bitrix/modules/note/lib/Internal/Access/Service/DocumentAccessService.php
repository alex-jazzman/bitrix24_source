<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Access\Service;

use Bitrix\Main\Access\AccessCode;
use Bitrix\Main\Application;
use Bitrix\Main\Config\Feature;
use Bitrix\Main\DB\Connection;
use Bitrix\Main\DB\TransactionException;
use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Main\ORM\Fields\Relations\Reference;
use Bitrix\Main\ORM\Query\Filter\ConditionTree;
use Bitrix\Main\ORM\Query\Join;
use Bitrix\Main\ORM\Query\Query;
use Bitrix\Main\Result;
use Bitrix\Main\Type\DateTime;
use Bitrix\Main\UserAccessTable;
use Bitrix\Note\Internal\Access\PortalAdmin;
use Bitrix\Note\Internal\Config\Feature\Templates;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Entity\RecycleBin\RecycleBinRecord;
use Bitrix\Note\Internal\Model\CollectionTable;
use Bitrix\Note\Internal\Model\DocumentAccessTable;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Model\EventTable;
use Bitrix\Note\Internal\Model\RecycleBinTable;
use Bitrix\Note\Internal\Model\TemplateTable;
use Bitrix\Note\Internal\Repository\CollectionRepository;
use Bitrix\Note\Internal\Repository\RecycleBinRepository;
use Bitrix\Note\Infrastructure\Agent\Access\SubtreeAclReconcileScheduler;
use Bitrix\Note\Internal\Service\Access\AccessRequestCloser;
use Bitrix\Note\Internal\Service\Access\AccessRequestRecipientResolver;
use Bitrix\Note\Internal\Service\Access\SubtreeAclReconciler;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\Document\ArticleFilter;
use Bitrix\Note\Internal\Service\History\EventLogService;
use Bitrix\Note\Internal\Service\Link\DocumentLinkIndexService;
use Bitrix\Note\Internal\Service\Search\SearchCache;
use Bitrix\Note\Internal\Service\Sidebar\SharedSectionReadService;
use Bitrix\Note\Internal\Service\Template\TemplateAccessWriter;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;

final class DocumentAccessService
{
	public const LEVEL_NONE = 0;
	public const LEVEL_VIEW = 10;
	public const LEVEL_EDIT = 20;
	public const LEVEL_CODE_NONE = 'none';
	public const LEVEL_CODE_VIEW = 'view';
	public const LEVEL_CODE_EDIT = 'edit';

	// Single source of truth for "no inheritance source" on an ACL row (b_note_document_access.SOURCE_DOCUMENT_ID).
	public const SOURCE_NONE = 0;

	// Grant scope for future read/write contracts: this document only vs. this document and its subtree.
	public const SCOPE_DOCUMENT = 'document';
	public const SCOPE_SUBTREE = 'subtree';

	// States of a knowledge base a caller may let through. The live state needs no name: it
	// is always allowed. The values match the ContentState of the read contracts, which the access
	// layer may not reference - the domain does not depend on the public surface.
	public const STATE_ARCHIVED = 'archived';
	public const STATE_TRASHED = 'trashed';

	private const ALLOWED_LEVELS = [self::LEVEL_NONE, self::LEVEL_VIEW, self::LEVEL_EDIT];

	// Kinds of a document the rules tell apart: the knowledge base description, a saved template and
	// an ordinary article.
	public const KIND_MAIN = 'main';
	public const KIND_TEMPLATE = 'template';
	public const KIND_ARTICLE = 'article';

	private const ERROR_TEMPLATE_PERMISSIONS = 'NOTE_ACCESS_TEMPLATE_PERMISSIONS';

	// Single pull command for both cascade delivery paths (collection + personal channel).
	private const COMMAND_ACCESS_CASCADE = PushNotificationService::COMMAND_ACCESS_CASCADE;

	/**
	 * How many CANDIDATES an expansion of subject codes into people may produce - not a count of
	 * recipients: the bound is applied before activity and effective level are looked at, so the
	 * audience that survives is normally smaller. Candidates are taken unique and ascending by user
	 * id, and one the later filters drop is NOT replaced from beyond the bound - counting the whole
	 * audience is the work this exists to avoid, so reaching it means the audience MAY be truncated
	 * and never that anyone certainly was. The personal-channel fan-out of a subtree grant and the
	 * audience of an access request share it; whether one user may grant access is not bounded by it.
	 */
	public const MAX_PERSONAL_RECIPIENTS = 5000;

	// Bounds the per-code membership expansion used for deny arithmetic. Held in memory as a
	// code => users map, so unlike the merged expansion it cannot stop at the recipient cap; without
	// its own bound a department code next to a deny would read the whole portal's memberships. Set
	// well above MAX_PERSONAL_RECIPIENTS because one user may appear under several codes.
	private const MAX_CODE_EXPANSION_ROWS = 20000;

	private const ERROR_INVALID_SCOPE_LEVEL = 'NOTE_ACCESS_INVALID_SCOPE_LEVEL';
	private const ERROR_ACCESS_REQUEST_OBSOLETE = 'NOTE_ACCESS_REQUEST_OBSOLETE';
	public const ERROR_ACCESS_REQUEST_NO_RIGHTS = 'NOTE_ACCESS_REQUEST_NO_RIGHTS';

	private static ?array $userHasAnyGrantCache = null;

	/** @var array<int, string> request-scoped self::KIND_* cache, keyed by documentId */
	private static array $documentKindCache = [];
	/** @var array<int, int> template id => owner, filled together with the kind */
	private static array $templateOwnerCache = [];
	/** @var array<int, bool> template id => open to everybody, filled together with the kind */
	private static array $templatePublicCache = [];

	/**
	 * @var array<int, array{archived: bool}|null> request-scoped state cache, keyed by
	 *      collectionId; a null entry is a base with no row at all, remembered so a listing of old
	 *      orphans does not re-ask for every card
	 */
	private static array $collectionStateCache = [];

	public static function normalizeLevel(string|int|null $level): int
	{
		if (is_int($level))
		{
			return in_array($level, self::ALLOWED_LEVELS, true) ? $level : self::LEVEL_NONE;
		}

		if (is_string($level) && is_numeric($level))
		{
			return self::normalizeLevel((int)$level);
		}

		$normalized = mb_strtolower(trim((string)$level));

		return match ($normalized)
		{
			self::LEVEL_CODE_VIEW => self::LEVEL_VIEW,
			self::LEVEL_CODE_EDIT => self::LEVEL_EDIT,
			default => self::LEVEL_NONE,
		};
	}

	public static function levelToCode(int $level): string
	{
		return match ($level)
		{
			self::LEVEL_VIEW => self::LEVEL_CODE_VIEW,
			self::LEVEL_EDIT => self::LEVEL_CODE_EDIT,
			default => self::LEVEL_CODE_NONE,
		};
	}

	public static function getDocumentLevel(int $documentId, int $userId, array $accessCodes): int
	{
		if ($documentId <= 0 || $userId <= 0)
		{
			return self::LEVEL_NONE;
		}

		$codes = array_values(array_unique(array_filter([
			...$accessCodes,
			'U' . $userId,
		], static fn($code) => is_string($code) && $code !== '' && $code !== '*')));

		$query = DocumentAccessTable::query()
			->setSelect(['SUBJECT_CODE', 'LEVEL', 'SOURCE_DOCUMENT_ID'])
			->where('DOCUMENT_ID', $documentId)
			->whereIn('SUBJECT_CODE', $codes)
			->exec()
		;

		$rows = [];
		while ($row = $query->fetch())
		{
			$rows[] = [
				'subject' => (string)$row['SUBJECT_CODE'],
				'level' => (int)$row['LEVEL'],
				'source' => (int)$row['SOURCE_DOCUMENT_ID'],
			];
		}

		return self::reduceDocumentLevel($rows, self::personalPrecedenceCode(['U' . $userId]));
	}

	/**
	 * Aggregates one subject's ACL rows on a single document into its document-level.
	 * Single source of truth for the formula — shared by getDocumentLevel() and
	 * batchGetEffectiveLevels().
	 *
	 * Rows split into explicit (SOURCE_DOCUMENT_ID == SOURCE_NONE) and inherited (source != 0).
	 * Without $personalSubjectCode every row weighs the same and any matched explicit deny collapses
	 * the explicit branch. With it ({@see personalPrecedenceCode()}) a personal explicit row has
	 * priority over group rows: a personal positive grant must open the document even if one of the
	 * user's groups carries an explicit deny, while a personal deny still closes the whole explicit
	 * branch. Without a personal row, any matched explicit deny collapses that branch as before.
	 * Inheritance remains hard and enters the result as a separate max branch.
	 *
	 * The personal grant opens the document, it does not lift the group deny: while a deny is in
	 * play, the level is exactly the personal one, never raised by the groups the deny covers. A
	 * personal `view` handed out from a notification therefore stays `view` even when one of the
	 * user's other groups holds `edit` on the same document (ADR: "only a personal read of one
	 * article is handed out; raising the level stays behind the permissions screen").
	 *
	 * @param array<int, array{level: int, source: int, subject?: string}> $rows
	 */
	public static function reduceDocumentLevel(array $rows, ?string $personalSubjectCode = null): int
	{
		$personalLevel = null;
		$personalDeny = false;
		$sharedLevel = self::LEVEL_NONE;
		$sharedDeny = false;
		$inheritedLevel = self::LEVEL_NONE;

		foreach ($rows as $row)
		{
			$level = (int)$row['level'];
			if ((int)$row['source'] === self::SOURCE_NONE)
			{
				$isPersonal = $personalSubjectCode !== null
					&& (string)($row['subject'] ?? '') === $personalSubjectCode;
				if ($isPersonal && $level === self::LEVEL_NONE)
				{
					$personalDeny = true;
				}
				elseif ($isPersonal)
				{
					$personalLevel = max($personalLevel ?? self::LEVEL_NONE, $level);
				}
				elseif ($level === self::LEVEL_NONE)
				{
					$sharedDeny = true;
				}
				else
				{
					$sharedLevel = max($sharedLevel, $level);
				}
			}
			else
			{
				// Inherited rows never carry a deny by construction; LEVEL_NONE would just add 0.
				$inheritedLevel = max($inheritedLevel, $level);
			}
		}

		$explicitLevel = match (true)
		{
			$personalDeny => self::LEVEL_NONE,
			$personalLevel !== null => $sharedDeny ? $personalLevel : max($personalLevel, $sharedLevel),
			$sharedDeny => self::LEVEL_NONE,
			default => $sharedLevel,
		};

		return max($explicitLevel, $inheritedLevel);
	}

	/**
	 * The code whose explicit row outweighs the user's group rows in {@see reduceDocumentLevel()} and
	 * its SQL and audience twins, or null when that rule is off. The rule ships with access requests:
	 * a personal grant handed out from a notification has to open the article under a group deny,
	 * and with the scenario switched off the portal weighs ACL rows the way it did before it.
	 *
	 * @param string[] $accessCodes the user's codes; the first `U{id}` among them is the personal one
	 */
	public static function personalPrecedenceCode(array $accessCodes): ?string
	{
		if (!self::isPersonalPrecedenceEnabled())
		{
			return null;
		}

		foreach ($accessCodes as $code)
		{
			if (is_string($code) && preg_match('/^U\d+$/D', $code) === 1)
			{
				return $code;
			}
		}

		return null;
	}

	private static function isPersonalPrecedenceEnabled(): bool
	{
		return Configuration::isAccessRequestEnabled();
	}

	public static function getEffectiveLevel(int $documentId, int $collectionId, int $userId, array $accessCodes): int
	{
		$levels = self::getAccessLevels($documentId, $collectionId, $userId, $accessCodes);

		return max($levels['collection'], $levels['document']);
	}

	/**
	 * Returns the (collection, document) pair of raw levels for a single user in one
	 * shot: two SELECTs (collection_access + document_access). Used where a caller
	 * needs both axes (e.g. effective `max()` plus `sharedAccess = col < VIEW`) and
	 * does not want to re-query the same rows twice.
	 *
	 * @return array{collection: int, document: int}
	 */
	public static function getAccessLevels(int $documentId, int $collectionId, int $userId, array $accessCodes): array
	{
		// Nobody holds a level on the system base, and the rights of a template are columns of its row.
		if (TemplatesCollection::isTemplates($collectionId))
		{
			return [
				'collection' => self::LEVEL_NONE,
				'document' => self::templateLevel($documentId, $userId),
			];
		}

		$collectionLevel = $collectionId > 0
			? CollectionAccessService::getUserLevel($collectionId, $userId, $accessCodes)
			: self::LEVEL_NONE;

		return [
			'collection' => $collectionLevel,
			'document' => self::getDocumentLevel($documentId, $userId, $accessCodes),
		];
	}

	/**
	 * Single-shot ACL snapshot for the current user against a (doc, col) pair.
	 * Costs at most two SELECTs (collection_access + document_access) for non-admins,
	 * and zero queries for admins / anonymous. Reuse it whenever a single request path
	 * needs several derived flags for the same document — avoids running multiple
	 * independent currentUserHasLevel checks against the same rows.
	 *
	 * Field semantics:
	 *  - canViewCollection / canEditCollection — strictly the collection-level
	 *    grants of the viewer. Use for tree/manage decisions.
	 *  - canManagePermissions — viewer has MODERATE on the collection.
	 *  - canView / canEdit — effective grants on the document
	 *    (max(collection, document)). Use for read/write of the document itself.
	 *  - sharedAccess — true when the viewer has no collection VIEW; the document is
	 *    reachable only via a document-level grant.
	 *
	 * @param string[] $allowStates self::STATE_* of the knowledge base the caller lets
	 *        through on top of the live state; the default is closed
	 * @return array{
	 *   canViewCollection: bool,
	 *   canEditCollection: bool,
	 *   canManagePermissions: bool,
	 *   canView: bool,
	 *   canEdit: bool,
	 *   sharedAccess: bool,
	 * }
	 */
	public static function getCurrentUserSnapshot(
		int $documentId,
		int $collectionId,
		bool $isArchived = false,
		array $allowStates = [],
	): array
	{
		// The state is checked before the administrator bypass: the bypass is a bypass of the
		// access level, and the state closes access in a layer of its own. Otherwise "closed by
		// default" would hold for everyone but the administrator. A template with the templates
		// switched off is closed the same way.
		if (
			!self::collectionStateAllowed($collectionId, $allowStates)
			|| self::isSwitchedOffTemplate($documentId, $collectionId)
		)
		{
			return [
				'canViewCollection' => false,
				'canEditCollection' => false,
				'canManagePermissions' => false,
				'canView' => false,
				'canEdit' => false,
				'sharedAccess' => true,
			];
		}

		if (PortalAdmin::isCurrentUserAdmin())
		{
			return [
				'canViewCollection' => true,
				'canEditCollection' => true,
				'canManagePermissions' => true,
				'canView' => true,
				'canEdit' => !$isArchived,
				'sharedAccess' => false,
			];
		}

		$userId = (int)CurrentUser::get()->getId();
		if ($userId <= 0 || $documentId <= 0 || $collectionId <= 0)
		{
			return [
				'canViewCollection' => false,
				'canEditCollection' => false,
				'canManagePermissions' => false,
				'canView' => false,
				'canEdit' => false,
				'sharedAccess' => true,
			];
		}

		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);
		$levels = self::getAccessLevels($documentId, $collectionId, $userId, $accessCodes);
		$effective = max($levels['collection'], $levels['document']);

		return [
			'canViewCollection' => $levels['collection'] >= CollectionAccessService::LEVEL_VIEW,
			'canEditCollection' => $levels['collection'] >= CollectionAccessService::LEVEL_MANAGE,
			'canManagePermissions' => $levels['collection'] >= CollectionAccessService::LEVEL_MODERATE,
			'canView' => $effective >= self::LEVEL_VIEW,
			'canEdit' => !$isArchived && self::allowsWrite($documentId, $levels),
			'sharedAccess' => $levels['collection'] < CollectionAccessService::LEVEL_VIEW,
		];
	}

	public static function currentUserHasLevel(int $documentId, int $collectionId, int $requiredLevel): bool
	{
		return self::userHasLevel(
			$documentId,
			$collectionId,
			(int)CurrentUser::get()->getId(),
			$requiredLevel,
		);
	}

	/**
	 * Whether a user holds at least the given level on a document — including the main-document write
	 * rule, which a bare getEffectiveLevel() comparison would miss.
	 *
	 * Takes the user explicitly because the question does not always come from the request's own user:
	 * Disk asks the document connector on behalf of whoever is opening an attachment. There is
	 * deliberately no second copy of this for the current user — one rule, one place, or the two drift
	 * apart on the next change to it.
	 */
	public static function userHasLevel(int $documentId, int $collectionId, int $userId, int $requiredLevel): bool
	{
		if ($requiredLevel <= self::LEVEL_NONE)
		{
			return true;
		}

		if ($userId <= 0 || $documentId <= 0 || self::isSwitchedOffTemplate($documentId, $collectionId))
		{
			return false;
		}

		// The state of the base closes writing for everybody, the administrator included, and it is
		// checked before the bypass for the same reason as in getCurrentUserSnapshot: the bypass is a
		// bypass of the level, and the state is a layer of its own. An archived base takes no writes,
		// whatever level the writer holds on it.
		if ($requiredLevel >= self::LEVEL_EDIT && !self::collectionStateAllowed($collectionId, []))
		{
			return false;
		}

		if (PortalAdmin::isAdmin($userId))
		{
			return true;
		}

		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);
		$levels = self::getAccessLevels($documentId, $collectionId, $userId, $accessCodes);

		if ($requiredLevel >= self::LEVEL_EDIT)
		{
			return self::allowsWrite($documentId, $levels);
		}

		return max($levels['collection'], $levels['document']) >= $requiredLevel;
	}

	/**
	 * Read access to the content of a document with the state of its base taken into account.
	 *
	 * A base in the recycle bin is governed as a whole by one right, and it is not the right to read:
	 * deleting a base no longer takes its ACL rows away, so a VIEW left there must open nothing.
	 * Every surface that serves the content of a document - versions, attachments, collaborative
	 * editing - asks this instead of a bare level.
	 */
	public static function canViewDocumentContent(int $documentId, int $collectionId, int $userId): bool
	{
		if (self::isSwitchedOffTemplate($documentId, $collectionId))
		{
			return false;
		}

		if (!self::isCollectionAlive($collectionId))
		{
			return self::canManageCollectionInRecycleBin($userId, $collectionId);
		}

		// A public template keeps its row for all employees while it lies in the bin; the bin lets only
		// its owner and an administrator see it, and the content must not outlive that by the id.
		if (TemplatesCollection::isTemplates($collectionId))
		{
			$trashRecord = (new RecycleBinRepository())->getByDocumentId($documentId);
			if ($trashRecord !== null)
			{
				return self::canViewInRecycleBin($userId, $trashRecord);
			}
		}

		return self::userHasLevel($documentId, $collectionId, $userId, self::LEVEL_VIEW);
	}

	/**
	 * {@see canViewDocumentContent()} for many documents at once: the states of their bases, the grants on the
	 * documents and the levels on the bases are read in one go each, not once per document.
	 *
	 * @param array<int, int> $collectionIdByDocumentId
	 * @return array<int, true> the documents whose content the user may read
	 */
	public static function documentsWithViewableContent(array $collectionIdByDocumentId, int $userId): array
	{
		if ($userId <= 0 || $collectionIdByDocumentId === [])
		{
			return [];
		}

		self::primeCollectionStates(array_values($collectionIdByDocumentId));

		$templatesOn = Feature::isEnabled(Templates::class);
		$viewable = [];
		$alive = [];
		$templateIds = [];
		foreach ($collectionIdByDocumentId as $documentId => $collectionId)
		{
			$isTemplate = TemplatesCollection::isTemplates($collectionId);
			if ($isTemplate && !$templatesOn)
			{
				continue;
			}

			if (self::isCollectionAlive($collectionId))
			{
				$alive[$documentId] = ['id' => $documentId, 'collectionId' => $collectionId];
				if ($isTemplate)
				{
					$templateIds[] = $documentId;
				}
			}
			elseif (self::canManageCollectionInRecycleBin($userId, $collectionId))
			{
				$viewable[$documentId] = true;
			}
		}

		foreach ((new RecycleBinRepository())->getByDocumentIds($templateIds) as $documentId => $trashRecord)
		{
			unset($alive[$documentId]);
			if (self::canViewInRecycleBin($userId, $trashRecord))
			{
				$viewable[$documentId] = true;
			}
		}

		$levels = self::batchGetEffectiveLevels(
			array_values($alive),
			CollectionAccessService::buildUserAccessCodes($userId),
			$userId,
		);
		foreach ($levels as $documentId => $level)
		{
			if ($level >= self::LEVEL_VIEW)
			{
				$viewable[$documentId] = true;
			}
		}

		return $viewable;
	}

	public static function currentUserCanViewDocumentContent(int $documentId, int $collectionId): bool
	{
		return self::canViewDocumentContent($documentId, $collectionId, (int)CurrentUser::get()->getId());
	}

	/**
	 * Write access to a document. Ordinary documents go by the effective level
	 * (max of the collection and document grants); a collection's main document — the
	 * knowledge base description — is writable only by a knowledge base administrator,
	 * i.e. MODERATE on the collection. Readers with EDIT (and document-level grants,
	 * which the description never has anyway) only view it.
	 *
	 * @param array{collection: int, document: int} $levels
	 */
	private static function allowsWrite(int $documentId, array $levels): bool
	{
		return match (self::resolveKind($documentId))
		{
			self::KIND_MAIN => $levels['collection'] >= CollectionAccessService::LEVEL_MODERATE,
			default => max($levels['collection'], $levels['document']) >= self::LEVEL_EDIT,
		};
	}

	/**
	 * With the templates switched off a template is not there for anybody, the administrator included: every
	 * surface that reaches a document by its id - collaboration, versions, attachments - asks the checks above.
	 * The flag is read first, so with the templates on this costs nothing; the base the caller has read
	 * spares the lookup for every document outside the base of templates.
	 */
	private static function isSwitchedOffTemplate(int $documentId, ?int $collectionId = null): bool
	{
		if (Feature::isEnabled(Templates::class))
		{
			return false;
		}

		if ($collectionId !== null && !TemplatesCollection::isTemplates($collectionId))
		{
			return false;
		}

		return self::resolveKind($documentId) === self::KIND_TEMPLATE;
	}

	/**
	 * The kind of a document as the access rules see it: self::KIND_MAIN, self::KIND_TEMPLATE or
	 * self::KIND_ARTICLE. A missing row is an article and is not remembered. Costs one PK lookup per
	 * document per request; the answer never changes within a hit.
	 */
	public static function resolveKind(int $documentId): string
	{
		if ($documentId <= 0)
		{
			return self::KIND_ARTICLE;
		}

		if (isset(self::$documentKindCache[$documentId]))
		{
			return self::$documentKindCache[$documentId];
		}

		$row = DocumentTable::query()
			->setSelect([
				'IS_MAIN',
				'COLLECTION_ID',
				'TEMPLATE_OWNER_ID' => 'TEMPLATE.OWNER_ID',
				'TEMPLATE_IS_PUBLIC' => 'TEMPLATE.IS_PUBLIC',
			])
			->registerRuntimeField(new Reference(
				'TEMPLATE',
				TemplateTable::class,
				Join::on('this.ID', 'ref.DOCUMENT_ID'),
				['join_type' => Join::TYPE_LEFT],
			))
			->where('ID', $documentId)
			->setLimit(1)
			->fetch()
		;

		if ($row === false)
		{
			return self::KIND_ARTICLE;
		}

		$kind = match (true)
		{
			$row['IS_MAIN'] === DocumentTable::IS_MAIN_YES => self::KIND_MAIN,
			TemplatesCollection::isTemplates((int)$row['COLLECTION_ID']) => self::KIND_TEMPLATE,
			default => self::KIND_ARTICLE,
		};
		if ($kind === self::KIND_TEMPLATE)
		{
			self::$templateOwnerCache[$documentId] = (int)$row['TEMPLATE_OWNER_ID'];
			self::$templatePublicCache[$documentId] = TemplateAccessWriter::flag($row['TEMPLATE_IS_PUBLIC']);
		}

		return self::$documentKindCache[$documentId] = $kind;
	}

	/**
	 * The level of a user on a template: its owner edits it, everybody reads a public one, nobody else
	 * holds anything - whatever rows b_note_document_access may have on it. The administrator bypass and
	 * the switched-off templates are the callers' layers.
	 */
	private static function templateLevel(int $documentId, int $userId): int
	{
		if ($userId <= 0 || self::resolveKind($documentId) !== self::KIND_TEMPLATE)
		{
			return self::LEVEL_NONE;
		}

		return self::templateLevelOf(
			$userId,
			self::$templateOwnerCache[$documentId] ?? 0,
			self::$templatePublicCache[$documentId] ?? false,
		);
	}

	private static function templateLevelOf(int $userId, int $ownerId, bool $isPublic): int
	{
		return match (true)
		{
			$ownerId > 0 && $ownerId === $userId => self::LEVEL_EDIT,
			$isPublic => self::LEVEL_VIEW,
			default => self::LEVEL_NONE,
		};
	}

	/**
	 * Who may change a template as a template - its visibility, its deletion: the owner and a portal
	 * administrator. Reading and editing the text go by the ordinary rights of the article.
	 */
	public static function canManageTemplate(int $userId, int $templateId): bool
	{
		if ($userId <= 0 || !Feature::isEnabled(Templates::class))
		{
			return false;
		}

		if (self::resolveKind($templateId) !== self::KIND_TEMPLATE)
		{
			return false;
		}

		return PortalAdmin::isAdmin($userId) || (self::$templateOwnerCache[$templateId] ?? 0) === $userId;
	}

	/**
	 * Source-aware full replacement of a document's manageable ACL.
	 *
	 * The incoming list is the complete desired state of the two MUTABLE row kinds on this
	 * document — ordinary explicit grants (scope 'document', SOURCE_NONE) and subtree markers
	 * (scope 'subtree', SOURCE == documentId). Derived rows inherited from an ancestor
	 * (SOURCE == ancestor id) are read-only and are NEVER touched here: the full-replace deletes
	 * only SOURCE_NONE rows, so editing a descendant's own permissions cannot revoke the access an
	 * active ancestor source pushed down onto it.
	 *
	 * @param array<int, array{subjectCode: string, level: string|int, scope?: string}> $permissions
	 */
	public static function replaceDocumentPermissions(
		int $documentId,
		array $permissions,
		int $actorId,
		?PushNotificationService $pushService = null,
		?DocumentLinkIndexService $linkIndexService = null,
	): Result
	{
		$result = new Result();
		if ($documentId <= 0)
		{
			$result->addError(new \Bitrix\Main\Error('Invalid document id'));

			return $result;
		}

		if (self::resolveKind($documentId) === self::KIND_TEMPLATE)
		{
			return $result->addError(self::templatePermissionsError());
		}

		// Desired end-state, split by scope. documentGrants → SOURCE_NONE rows (level may be NONE =
		// explicit deny); subtreeGrants → markers (positive level only).
		$documentGrants = [];
		$subtreeGrants = [];
		foreach ($permissions as $permission)
		{
			$subjectCode = (string)($permission['subjectCode'] ?? '');
			$level = self::normalizeLevel($permission['level'] ?? self::LEVEL_NONE);
			$scope = self::normalizeScope($permission['scope'] ?? self::SCOPE_DOCUMENT);

			if ($subjectCode === '*' || !AccessCode::isValid($subjectCode))
			{
				continue;
			}

			if ($scope === self::SCOPE_SUBTREE)
			{
				if ($level === self::LEVEL_NONE)
				{
					// "none + subtree" is not a subtree-wide deny — inheritance carries access, not
					// its absence — so the combination is rejected rather than silently downgraded.
					$result->addError(new \Bitrix\Main\Error(
						'Subtree scope requires a positive level',
						self::ERROR_INVALID_SCOPE_LEVEL,
					));

					return $result;
				}
				$subtreeGrants[$subjectCode] = $level;
			}
			else
			{
				$documentGrants[$subjectCode] = $level;
			}
		}

		// A subject may not hold a marker and an ordinary explicit row simultaneously; the subtree
		// scope wins if a malformed payload lists the same subject twice.
		foreach (array_keys($subtreeGrants) as $subjectCode)
		{
			unset($documentGrants[$subjectCode]);
		}

		$oldExplicit = self::fetchGrantsBySource($documentId, self::SOURCE_NONE);
		$oldMarkers = self::fetchGrantsBySource($documentId, $documentId);
		$oldStamps = self::fetchGrantStamps($documentId);

		ksort($documentGrants);
		ksort($subtreeGrants);
		$explicitChanged = $oldExplicit !== $documentGrants;
		$markersChanged = $oldMarkers !== $subtreeGrants;
		$grantsChanged = $explicitChanged || $markersChanged;

		$affectedSubjects = self::collectAffectedSubjects($oldExplicit, $documentGrants, $oldMarkers, $subtreeGrants);
		$grantedSubjectCodes = [];
		$newGrants = $documentGrants + $subtreeGrants;
		foreach (array_keys($affectedSubjects) as $subjectCode)
		{
			if (($newGrants[$subjectCode] ?? self::LEVEL_NONE) >= self::LEVEL_VIEW)
			{
				$grantedSubjectCodes[] = $subjectCode;
			}
		}

		$hadAclBefore = self::hasAnyAclRow($documentId);
		$hasAclAfter = !empty($documentGrants) || !empty($subtreeGrants);
		$collectionId = (int)(self::resolveDocumentCollectionId($documentId) ?? 0);

		$connection = Application::getConnection();
		$connection->startTransaction();
		$committed = false;
		$affectedDocumentIds = [$documentId];
		try
		{
			// Replace ordinary explicit rows only (also sweeps the legacy '*' policy row, SOURCE_NONE).
			DocumentAccessTable::deleteByFilter([
				'=DOCUMENT_ID' => $documentId,
				'=SOURCE_DOCUMENT_ID' => self::SOURCE_NONE,
			]);
			if (!empty($documentGrants))
			{
				self::insertExplicitRows($documentId, $documentGrants, $actorId, $oldStamps);
			}

			// Markers alone decide what this source pushes down, so an unchanged marker set means an
			// unchanged target: convergeMarkers writes nothing and reconcile walks the whole subtree
			// only to find no diff. An explicit-only save (the common case on a document that also
			// shares its subtree) must not pay for that walk.
			if ($markersChanged)
			{
				self::convergeMarkers($connection, $documentId, $subtreeGrants, $oldMarkers, $actorId, $oldStamps);

				if ($collectionId > 0)
				{
					// A subtree grant to a huge audience can exceed the sync widen threshold; the queue
					// sink hands that widen to the durable agent (P4.T6). Narrowing stays synchronous.
					$descendantIds = (new SubtreeAclReconciler(null, new SubtreeAclReconcileScheduler()))
						->reconcile($documentId, $collectionId)
					;
					foreach ($descendantIds as $descId)
					{
						$affectedDocumentIds[] = (int)$descId;
					}
				}
			}

			// Fires only when the manageable grant set actually changed — an idempotent re-save must
			// not add a history event.
			if ($grantsChanged && Configuration::isActivityEnabled())
			{
				(new EventLogService())->record(EventTable::SCOPE_DOCUMENT, $documentId, 'access_changed', $actorId);
			}

			$connection->commitTransaction();
			$committed = true;
		}
		catch (\Throwable $e)
		{
			$connection->rollbackTransaction();
			$result->addError(new \Bitrix\Main\Error($e->getMessage()));
		}

		self::$userHasAnyGrantCache = null;
		SearchCache::invalidateWindows();

		if ($committed)
		{
			if ($hadAclBefore || $hasAclAfter)
			{
				// Root editor refetches its own capabilities (EVENT contract unchanged by EVENT-01).
				self::dispatchDocumentCapabilities($documentId, $pushService);
			}

			if ($grantsChanged && $collectionId > 0)
			{
				try
				{
					$linkService = $linkIndexService ?? new DocumentLinkIndexService();
					$affectedDocumentIds = array_values(array_unique($affectedDocumentIds));
					if (count($affectedDocumentIds) > PushNotificationService::REALTIME_BATCH_THRESHOLD)
					{
						$linkService->notifyMentionTargetCollectionChanged($collectionId);
					}
					else
					{
						$linkService->notifyMentionTargetsChanged($affectedDocumentIds);
					}
				}
				catch (\Throwable)
				{
				}
				self::dispatchAccessCascade(
					$collectionId,
					array_values(array_unique($affectedDocumentIds)),
					array_keys($affectedSubjects),
					$pushService,
				);
			}

			if ($grantedSubjectCodes !== [])
			{
				// Never throws: it runs after the commit and outside the try/catch above, so a
				// refusal of its own must not be reported as a failed permission save.
				(new AccessRequestCloser())->closeGrantedOnDocument(
					$documentId,
					$grantedSubjectCodes,
					$collectionId,
				);
			}
		}

		return $result;
	}

	/**
	 * Grants one user view access to one live document without replacing the rest of its ACL.
	 */
	public static function grantUserLevel(
		int $documentId,
		int $userId,
		int $level,
		int $actorId,
		?PushNotificationService $pushService = null,
	): Result
	{
		$result = new Result();
		if ($documentId <= 0 || $userId <= 0 || $level !== self::LEVEL_VIEW)
		{
			return $result->addError(new \Bitrix\Main\Error('Invalid document grant parameters.'));
		}

		if (self::resolveKind($documentId) === self::KIND_TEMPLATE)
		{
			return $result->addError(self::templatePermissionsError());
		}

		$connection = Application::getConnection();
		$connection->startTransaction();
		$transactionStarted = true;
		$collectionId = 0;
		$changed = false;

		try
		{
			$document = $connection->query(
				'SELECT ID, COLLECTION_ID, IS_ARCHIVED FROM b_note_document'
				. ' WHERE ID = ' . $documentId . ' FOR UPDATE',
			)->fetch();
			$trashed = RecycleBinTable::query()
				->setSelect(['ID'])
				->where('DOCUMENT_ID', $documentId)
				->setLimit(1)
				->fetch()
			;

			if ($document === false || $document['IS_ARCHIVED'] === 'Y' || $trashed !== false)
			{
				$transactionStarted = false;
				$connection->commitTransaction();

				return $result->addError(new \Bitrix\Main\Error(
					'Document is no longer available.',
					self::ERROR_ACCESS_REQUEST_OBSOLETE,
				));
			}

			$collectionId = (int)$document['COLLECTION_ID'];
			$collection = $connection->query(
				'SELECT ID FROM b_note_collection WHERE ID = ' . $collectionId . ' FOR UPDATE',
			)->fetch();
			if (
				$collection === false
				|| !(new AccessRequestRecipientResolver())->canGrantFromMaterializedCodes($actorId, $documentId)
			)
			{
				$transactionStarted = false;
				$connection->commitTransaction();

				return $result->addError(new \Bitrix\Main\Error(
					'Access request grantor is no longer authorized.',
					self::ERROR_ACCESS_REQUEST_NO_RIGHTS,
				));
			}

			$subjectCode = 'U' . $userId;
			$existing = DocumentAccessTable::query()
				->setSelect(['ID', 'LEVEL'])
				->where('DOCUMENT_ID', $documentId)
				->where('SUBJECT_CODE', $subjectCode)
				->where('SOURCE_DOCUMENT_ID', self::SOURCE_NONE)
				->setLimit(1)
				->fetch()
			;

			if ($existing !== false && (int)$existing['LEVEL'] >= $level)
			{
				$transactionStarted = false;
				$connection->commitTransaction();

				return $result;
			}

			$writeResult = $existing === false
				? DocumentAccessTable::add([
					'DOCUMENT_ID' => $documentId,
					'SUBJECT_CODE' => $subjectCode,
					'LEVEL' => $level,
					'SOURCE_DOCUMENT_ID' => self::SOURCE_NONE,
					'CREATED_BY' => $actorId,
					'CREATED_AT' => new DateTime(),
				])
				: DocumentAccessTable::update((int)$existing['ID'], [
					'LEVEL' => $level,
					'CREATED_BY' => $actorId,
					'CREATED_AT' => new DateTime(),
				]);

			if (!$writeResult->isSuccess())
			{
				$transactionStarted = false;
				self::rollbackGrantTransaction($connection);

				return $result->addErrors($writeResult->getErrors());
			}

			if (Configuration::isActivityEnabled())
			{
				(new EventLogService())->record(EventTable::SCOPE_DOCUMENT, $documentId, 'access_changed', $actorId);
			}

			$transactionStarted = false;
			$connection->commitTransaction();
			$changed = true;
		}
		catch (\Throwable $exception)
		{
			if ($transactionStarted)
			{
				$transactionStarted = false;
				self::rollbackGrantTransaction($connection);
			}

			return $result->addError(new \Bitrix\Main\Error($exception->getMessage()));
		}

		self::$userHasAnyGrantCache = null;
		SearchCache::invalidateWindows();

		if ($changed)
		{
			try
			{
				self::dispatchDocumentCapabilities($documentId, $pushService);
				self::dispatchAccessCascade($collectionId, [$documentId], ['U' . $userId], $pushService);
			}
			catch (\Throwable)
			{
			}
		}

		return $result;
	}

	private static function templatePermissionsError(): \Bitrix\Main\Error
	{
		return new \Bitrix\Main\Error(
			'The visibility of a template is changed only by its switch.',
			self::ERROR_TEMPLATE_PERMISSIONS,
		);
	}

	private static function rollbackGrantTransaction(Connection $connection): void
	{
		try
		{
			$connection->rollbackTransaction();
		}
		catch (TransactionException)
		{
		}
	}

	private static function normalizeScope(string|null $scope): string
	{
		return mb_strtolower(trim((string)$scope)) === self::SCOPE_SUBTREE
			? self::SCOPE_SUBTREE
			: self::SCOPE_DOCUMENT;
	}

	/**
	 * @return array<string, int> subjectCode => level for rows of the given source (excludes '*'),
	 *                             sorted by key for order-independent diffing
	 */
	private static function fetchGrantsBySource(int $documentId, int $source): array
	{
		$rows = DocumentAccessTable::query()
			->setSelect(['SUBJECT_CODE', 'LEVEL'])
			->where('DOCUMENT_ID', $documentId)
			->where('SOURCE_DOCUMENT_ID', $source)
			->where('SUBJECT_CODE', '!=', '*')
			->fetchAll()
		;

		$map = [];
		foreach ($rows as $row)
		{
			$map[(string)$row['SUBJECT_CODE']] = (int)$row['LEVEL'];
		}
		ksort($map);

		return $map;
	}

	/**
	 * When and by whom each subject was granted the document, explicitly or by a subtree marker; for a
	 * subject that has both, the higher level wins, and of equal ones the later grant.
	 *
	 * @return array<string, array{level: int, createdAt: DateTime, createdBy: int}>
	 */
	private static function fetchGrantStamps(int $documentId): array
	{
		$rows = DocumentAccessTable::query()
			->setSelect(['SUBJECT_CODE', 'LEVEL', 'CREATED_AT', 'CREATED_BY'])
			->where('DOCUMENT_ID', $documentId)
			->whereIn('SOURCE_DOCUMENT_ID', [self::SOURCE_NONE, $documentId])
			->where('SUBJECT_CODE', '!=', '*')
			->fetchAll()
		;

		$stamps = [];
		foreach ($rows as $row)
		{
			$subjectCode = (string)$row['SUBJECT_CODE'];
			$level = (int)$row['LEVEL'];
			$createdAt = $row['CREATED_AT'];
			if (!($createdAt instanceof DateTime))
			{
				continue;
			}
			$known = $stamps[$subjectCode] ?? null;
			if ($known !== null)
			{
				$knownIsLater = $known['createdAt']->getTimestamp() >= $createdAt->getTimestamp();
				if ($known['level'] > $level || ($known['level'] === $level && $knownIsLater))
				{
					continue;
				}
			}
			$stamps[$subjectCode] = [
				'level' => $level,
				'createdAt' => $createdAt,
				'createdBy' => (int)$row['CREATED_BY'],
			];
		}

		return $stamps;
	}

	/**
	 * The date and the author a grant is saved with. A grant keeps them while its level does not rise: a
	 * re-save of the list, or a change of another subject's row, is not a new share for this subject, and
	 * the "shared with me" section dates its rows and names who shared by them.
	 *
	 * @param array<string, array{level: int, createdAt: DateTime, createdBy: int}> $oldStamps
	 * @return array{createdAt: DateTime, createdBy: int}
	 */
	private static function stampOf(
		string $subjectCode,
		int $level,
		array $oldStamps,
		DateTime $now,
		int $actorId,
	): array
	{
		$old = $oldStamps[$subjectCode] ?? null;
		if ($old !== null && $level <= $old['level'])
		{
			return ['createdAt' => $old['createdAt'], 'createdBy' => $old['createdBy']];
		}

		return ['createdAt' => $now, 'createdBy' => $actorId];
	}

	/**
	 * @param array<string, int> $grants subjectCode => level
	 * @param array<string, array{level: int, createdAt: DateTime, createdBy: int}> $oldStamps
	 */
	private static function insertExplicitRows(int $documentId, array $grants, int $actorId, array $oldStamps): void
	{
		$now = new DateTime();
		$rows = [];
		foreach ($grants as $subjectCode => $level)
		{
			$stamp = self::stampOf((string)$subjectCode, (int)$level, $oldStamps, $now, $actorId);
			$rows[] = [
				'CREATED_AT' => $stamp['createdAt'],
				'DOCUMENT_ID' => $documentId,
				'SUBJECT_CODE' => (string)$subjectCode,
				'LEVEL' => (int)$level,
				'SOURCE_DOCUMENT_ID' => self::SOURCE_NONE,
				'CREATED_BY' => $stamp['createdBy'],
			];
		}

		DocumentAccessTable::addMulti($rows, true);
	}

	/**
	 * Converge subtree markers on the root to the desired set: drop markers whose subject
	 * left the set, UPSERT the rest (cross-DB). A marker whose level rose is dated anew, like an
	 * explicit grant; any other keeps its date and author on conflict.
	 *
	 * @param array<string, int> $newMarkers subjectCode => level
	 * @param array<string, int> $oldMarkers subjectCode => level before the save
	 * @param array<string, array{level: int, createdAt: DateTime, createdBy: int}> $oldStamps
	 */
	private static function convergeMarkers(
		$connection,
		int $documentId,
		array $newMarkers,
		array $oldMarkers,
		int $actorId,
		array $oldStamps,
	): void
	{
		// The '*' marker is never produced by this path ('*' is rejected upstream), but both the
		// empty and the non-empty converge must treat it the same way — never sweep it.
		$staleFilter = [
			'=DOCUMENT_ID' => $documentId,
			'=SOURCE_DOCUMENT_ID' => $documentId,
			'!=SUBJECT_CODE' => '*',
		];
		if (!empty($newMarkers))
		{
			$staleFilter['!@SUBJECT_CODE'] = array_keys($newMarkers);
		}
		DocumentAccessTable::deleteByFilter($staleFilter);

		if (empty($newMarkers))
		{
			return;
		}

		$sqlHelper = $connection->getSqlHelper();
		$now = new DateTime();
		$raised = [];
		$kept = [];
		foreach ($newMarkers as $subjectCode => $level)
		{
			$subjectCode = (string)$subjectCode;
			$stamp = self::stampOf($subjectCode, (int)$level, $oldStamps, $now, $actorId);
			$row = [
				'DOCUMENT_ID' => $documentId,
				'SUBJECT_CODE' => $subjectCode,
				'LEVEL' => (int)$level,
				'SOURCE_DOCUMENT_ID' => $documentId,
				'CREATED_BY' => $stamp['createdBy'],
				'CREATED_AT' => $stamp['createdAt'],
			];
			if (isset($oldMarkers[$subjectCode]) && (int)$level > $oldMarkers[$subjectCode])
			{
				$raised[] = $row;
			}
			else
			{
				$kept[] = $row;
			}
		}

		$batches = [
			[$kept, ['LEVEL']],
			[$raised, ['LEVEL', 'CREATED_AT', 'CREATED_BY']],
		];
		foreach ($batches as [$rows, $updateFields])
		{
			if ($rows === [])
			{
				continue;
			}

			$sql = $sqlHelper->prepareMergeValues(
				DocumentAccessTable::getTableName(),
				['DOCUMENT_ID', 'SUBJECT_CODE', 'SOURCE_DOCUMENT_ID'],
				$rows,
				$updateFields,
			);
			if ($sql !== '')
			{
				$connection->queryExecute($sql);
			}
		}
	}

	/**
	 * Subjects whose grant changed across explicit and marker rows — a safe superset for the
	 * personal-channel fan-out (over-notifying only triggers a harmless refetch on the client).
	 *
	 * @param array<string, int> $oldExplicit
	 * @param array<string, int> $newExplicit
	 * @param array<string, int> $oldMarkers
	 * @param array<string, int> $newMarkers
	 * @return array<string, true>
	 */
	private static function collectAffectedSubjects(
		array $oldExplicit,
		array $newExplicit,
		array $oldMarkers,
		array $newMarkers,
	): array
	{
		$affected = [];
		foreach (array_keys($oldExplicit + $newExplicit) as $subjectCode)
		{
			if (($oldExplicit[$subjectCode] ?? null) !== ($newExplicit[$subjectCode] ?? null))
			{
				$affected[$subjectCode] = true;
			}
		}
		foreach (array_keys($oldMarkers + $newMarkers) as $subjectCode)
		{
			if (($oldMarkers[$subjectCode] ?? null) !== ($newMarkers[$subjectCode] ?? null))
			{
				$affected[$subjectCode] = true;
			}
		}

		return $affected;
	}

	/**
	 * Publish the cascade pull after commit over two paths:
	 *   1. collection channel — reaches viewers already subscribed to NOTE_COLLECTION_{cid};
	 *   2. personal channel of every affected recipient — a subtree grantee has no collection access
	 *      (not subscribed to the collection tag) and would otherwise miss the change on first grant
	 *      and on revoke.
	 *
	 * @param int[] $affectedDocumentIds
	 * @param string[] $affectedSubjectCodes
	 */
	private static function dispatchAccessCascade(
		int $collectionId,
		array $affectedDocumentIds,
		array $affectedSubjectCodes,
		?PushNotificationService $pushService,
	): void
	{
		if (!Configuration::isAccessCascadeBroadcastEnabled())
		{
			return;
		}

		$push = $pushService ?? new PushNotificationService();

		// Path 1: collection cascade (threshold-aware payload handled inside emitDocumentCascade).
		$push->emitDocumentCascade($collectionId, $affectedDocumentIds, self::COMMAND_ACCESS_CASCADE);

		// The count of new shared rows is personal and costs a read of the section per reader, so it goes to
		// readers named by their own code only, not to every member of a department or a group.
		(new SharedSectionReadService())->notifyAccessChanged(
			CollectionAccessService::splitSubjectCodes($affectedSubjectCodes)['userIds'],
		);

		// Path 2: personal channel per affected recipient.
		$userIds = self::resolveSubjectUserIds($affectedSubjectCodes);
		if (empty($userIds))
		{
			return;
		}

		$requestRefetch = count($affectedDocumentIds) > PushNotificationService::REALTIME_BATCH_THRESHOLD;
		$personalPayload = $requestRefetch
			? ['collectionId' => $collectionId, 'requestRefetch' => true]
			: ['collectionId' => $collectionId, 'documentIds' => array_values(array_map('intval', $affectedDocumentIds))];

		$push->dispatchAfterCommit(static function () use ($push, $userIds, $personalPayload): void {
			$push->sendToUserChannels($userIds, self::COMMAND_ACCESS_CASCADE, $personalPayload);
		});
	}

	/**
	 * Cascade pull for rows the background reconciler materialised. A widen past the sync
	 * threshold has no request behind it, so without this the grantee keeps seeing a partial subtree
	 * until a full reload: the rows arrive, but nobody tells the open client. Emitted per agent tick,
	 * not per chunk, so a huge source converges visibly without a push storm.
	 *
	 * @param int[] $documentIds
	 * @param string[] $subjectCodes
	 */
	public static function notifyMaterialisedSubtree(
		int $collectionId,
		array $documentIds,
		array $subjectCodes,
		?PushNotificationService $pushService = null,
	): void
	{
		if ($collectionId <= 0 || empty($documentIds) || empty($subjectCodes))
		{
			return;
		}

		self::dispatchAccessCascade($collectionId, $documentIds, $subjectCodes, $pushService);
	}

	/**
	 * Reverse-resolves subject access codes to concrete user ids for the personal push path. The
	 * split into people named outright and codes to look up is the shared one
	 * ({@see CollectionAccessService::splitSubjectCodes()}); what is this method's own is the bound
	 * it keeps - the query stops at what is left of the cap, without an order, because a push fan-out
	 * past the cap is truncated whichever people it truncates to.
	 *
	 * @param string[] $subjectCodes
	 * @return int[] distinct user ids (bounded by {@see MAX_PERSONAL_RECIPIENTS})
	 */
	public static function resolveSubjectUserIds(array $subjectCodes): array
	{
		$split = CollectionAccessService::splitSubjectCodes($subjectCodes);

		$userIds = [];
		foreach ($split['userIds'] as $namedUserId)
		{
			$userIds[$namedUserId] = true;
			if (count($userIds) >= self::MAX_PERSONAL_RECIPIENTS)
			{
				return array_keys($userIds);
			}
		}

		foreach (array_chunk($split['lookupCodes'], CollectionAccessService::QUERY_CHUNK_SIZE) as $chunk)
		{
			$remaining = self::MAX_PERSONAL_RECIPIENTS - count($userIds);
			if ($remaining <= 0)
			{
				break;
			}

			// The cap has to bound the QUERY, not the loop over its result: a single department code
			// covers the whole portal, and fetchAll() would materialise all of it before the cap
			// discarded the tail. LIMIT counts rows, not new users, so a chunk that mostly repeats
			// already-seen users can stop below the cap — acceptable, since being at the cap already
			// means the audience is truncated.
			$rows = UserAccessTable::query()
				->setSelect(['USER_ID'])
				->whereIn('ACCESS_CODE', $chunk)
				->setDistinct()
				->setLimit($remaining)
				->exec()
			;
			while ($row = $rows->fetch())
			{
				$uid = (int)$row['USER_ID'];
				if ($uid > 0)
				{
					$userIds[$uid] = true;
				}
			}
		}

		return array_keys($userIds);
	}

	/**
	 * The same expansion as {@see resolveSubjectUserIds()} under the caller's budget, telling whether the
	 * result is the whole audience. The size of the result says nothing about that: a chunk query asks one
	 * row past what is left of the budget, and only getting it - or running out of budget with codes still
	 * unread - marks the audience incomplete. '*' has no membership rows, so it is never complete.
	 *
	 * @param string[] $subjectCodes
	 * @return array{userIds: int[], complete: bool}
	 */
	public static function resolveSubjectAudience(array $subjectCodes, int $limit): array
	{
		$split = CollectionAccessService::splitSubjectCodes($subjectCodes);
		$truncated = false;

		$userIds = [];
		foreach ($split['userIds'] as $namedUserId)
		{
			if (count($userIds) >= $limit)
			{
				return ['userIds' => array_keys($userIds), 'complete' => false];
			}
			$userIds[$namedUserId] = true;
		}

		foreach (array_chunk($split['lookupCodes'], CollectionAccessService::QUERY_CHUNK_SIZE) as $chunk)
		{
			$remaining = $limit - count($userIds);
			if ($remaining <= 0)
			{
				$truncated = true;
				break;
			}

			$rows = UserAccessTable::query()
				->setSelect(['USER_ID'])
				->whereIn('ACCESS_CODE', $chunk)
				->setDistinct()
				->setLimit($remaining + 1)
				->exec()
			;
			$fetched = 0;
			while ($row = $rows->fetch())
			{
				if (++$fetched > $remaining)
				{
					$truncated = true;
					break;
				}

				$uid = (int)$row['USER_ID'];
				if ($uid > 0)
				{
					$userIds[$uid] = true;
				}
			}

			if ($truncated)
			{
				break;
			}
		}

		return [
			'userIds' => array_keys($userIds),
			'complete' => !$truncated && !in_array('*', $subjectCodes, true),
		];
	}

	/**
	 * Users whose EFFECTIVE document-level access is above none on at least one of the given
	 * documents. This is the audience of the "Shared with me" tree: they see these documents
	 * without collection access, so tree changes must reach them through their personal pull
	 * channel (the collection channel is closed to them, and subscribing them to it would leak
	 * titles of documents they may not see).
	 *
	 * "Effective" is what {@see reduceDocumentLevel} computes, and it is NOT the same as "holds a
	 * positive row": a matched deny closes the explicit branch. While access requests are on, a personal
	 * positive grant overrides group denies ({@see personalPrecedenceCode()}); a personal deny never does.
	 * Inheritance is hard and a deny cannot touch it, so a derived row always keeps its holder in.
	 *
	 * @param int[] $documentIds
	 * @return int[] distinct user ids
	 */
	public static function resolveGranteeUserIds(array $documentIds): array
	{
		$ids = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
		if (empty($ids))
		{
			return [];
		}

		// Codes that grant unconditionally — every derived row, plus (below) the explicit rows of
		// documents carrying no deny at all. That is the overwhelmingly common case and it stays one
		// bulk expansion, exactly as before.
		$plainCodes = [];
		/** @var array<int, array<string, true>> $explicitByDocument */
		$explicitByDocument = [];
		/** @var array<int, array<string, true>> $denyByDocument */
		$denyByDocument = [];

		foreach (array_chunk($ids, CollectionAccessService::QUERY_CHUNK_SIZE) as $chunk)
		{
			$rows = DocumentAccessTable::query()
				->setSelect(['DOCUMENT_ID', 'SUBJECT_CODE', 'LEVEL', 'SOURCE_DOCUMENT_ID'])
				->whereIn('DOCUMENT_ID', $chunk)
				->exec()
			;
			while ($row = $rows->fetch())
			{
				$code = (string)($row['SUBJECT_CODE'] ?? '');
				if ($code === '')
				{
					continue;
				}

				$level = (int)$row['LEVEL'];
				if ((int)$row['SOURCE_DOCUMENT_ID'] !== self::SOURCE_NONE)
				{
					if ($level > self::LEVEL_NONE)
					{
						$plainCodes[$code] = true;
					}

					continue;
				}

				$documentId = (int)$row['DOCUMENT_ID'];
				if ($level > self::LEVEL_NONE)
				{
					$explicitByDocument[$documentId][$code] = true;
				}
				else
				{
					$denyByDocument[$documentId][$code] = true;
				}
			}
		}

		foreach ($explicitByDocument as $documentId => $codes)
		{
			if (!isset($denyByDocument[$documentId]))
			{
				$plainCodes += $codes;
				unset($explicitByDocument[$documentId]);
			}
		}

		$userIds = array_fill_keys(self::resolveSubjectUserIds(array_keys($plainCodes)), true);
		if (empty($explicitByDocument))
		{
			return array_keys($userIds);
		}

		// Only documents that actually carry a deny get here, so the per-document set arithmetic runs
		// over a handful of them. Each code is expanded once and reused across those documents; the
		// memory this holds is of the same order as the audience it produces.
		// Deny codes go in FIRST: the expansion is row-bounded, and truncating it must never make a
		// denied user look allowed. Dropping the tail of a positive code only costs that user a live
		// update (their client catches up on the next load); dropping a deny would push to someone the
		// document is explicitly closed to.
		$codesToExpand = [];
		foreach ($denyByDocument as $documentId => $codes)
		{
			if (isset($explicitByDocument[$documentId]))
			{
				$codesToExpand += $codes;
			}
		}
		foreach ($explicitByDocument as $codes)
		{
			$codesToExpand += $codes;
		}
		$usersByCode = self::expandCodesToUsers(array_keys($codesToExpand));
		$personalPrecedence = self::isPersonalPrecedenceEnabled();

		foreach ($explicitByDocument as $documentId => $codes)
		{
			$denied = [];
			$personallyDenied = [];
			foreach (array_keys($denyByDocument[$documentId]) as $code)
			{
				$denied += $usersByCode[$code] ?? [];
				if (preg_match('/^U(\d+)$/D', $code, $matches) === 1)
				{
					$personallyDenied[(int)$matches[1]] = true;
				}
			}

			$personallyGranted = [];
			if ($personalPrecedence)
			{
				foreach (array_keys($codes) as $code)
				{
					if (preg_match('/^U(\d+)$/D', $code, $matches) === 1)
					{
						$personallyGranted[(int)$matches[1]] = true;
					}
				}
			}

			foreach (array_keys($codes) as $code)
			{
				foreach (array_keys($usersByCode[$code] ?? []) as $userId)
				{
					if (
						!isset($personallyDenied[$userId])
						&& (isset($personallyGranted[$userId]) || !isset($denied[$userId]))
					)
					{
						$userIds[$userId] = true;
					}
				}
			}
		}

		if (count($userIds) > self::MAX_PERSONAL_RECIPIENTS)
		{
			$userIds = array_slice($userIds, 0, self::MAX_PERSONAL_RECIPIENTS, true);
		}

		return array_keys($userIds);
	}

	/**
	 * Expands access codes to their members, KEEPING the code → users mapping — unlike
	 * {@see resolveSubjectUserIds}, which only needs the union and can merge the codes before
	 * querying. Needed where a user's membership has to be weighed against a deny on the same
	 * document, which the merged form can no longer tell apart.
	 *
	 * @param string[] $codes
	 * @return array<string, array<int, true>>
	 */
	private static function expandCodesToUsers(array $codes): array
	{
		$byCode = [];
		$lookupCodes = [];
		foreach ($codes as $code)
		{
			if (preg_match('/^U(\d+)$/', $code, $matches) === 1)
			{
				$userId = (int)$matches[1];
				$byCode[$code] = $userId > 0 ? [$userId => true] : [];
			}
			else
			{
				$byCode[$code] = [];
				$lookupCodes[] = $code;
			}
		}

		$budget = self::MAX_CODE_EXPANSION_ROWS;
		foreach (array_chunk($lookupCodes, CollectionAccessService::QUERY_CHUNK_SIZE) as $chunk)
		{
			if ($budget <= 0)
			{
				break;
			}

			$rows = UserAccessTable::query()
				->setSelect(['ACCESS_CODE', 'USER_ID'])
				->whereIn('ACCESS_CODE', $chunk)
				->setLimit($budget)
				->exec()
			;
			while ($row = $rows->fetch())
			{
				$budget--;
				$userId = (int)$row['USER_ID'];
				if ($userId > 0)
				{
					$byCode[(string)$row['ACCESS_CODE']][$userId] = true;
				}
			}
		}

		return $byCode;
	}

	private static function hasAnyAclRow(int $documentId): bool
	{
		if ($documentId <= 0)
		{
			return false;
		}

		$row = DocumentAccessTable::query()
			->setSelect(['ID'])
			->where('DOCUMENT_ID', $documentId)
			->setLimit(1)
			->exec()
			->fetch()
		;

		return $row !== false;
	}

	private static function dispatchDocumentCapabilities(int $documentId, ?PushNotificationService $pushService): void
	{
		if (!Configuration::isAccessCascadeBroadcastEnabled())
		{
			return;
		}

		$push = $pushService ?? new PushNotificationService();
		$push->dispatchAfterCommit(static function () use ($push, $documentId): void {
			$push->sendByTag(
				'NOTE_DOC_' . $documentId . '_ACL',
				'documentCapabilities',
				['documentId' => $documentId],
			);
		});
	}

	/**
	 * One entry per ACL row (excluding the legacy '*' policy row). Scope/source read
	 * straight from SOURCE_DOCUMENT_ID — there is no separate scope store:
	 *   - source = SOURCE_NONE   → explicit grant on this document (scope 'document', mutable).
	 *   - source = $documentId   → subtree-scope marker on this document itself (scope 'subtree',
	 *                              mutable — this is where the grant originates).
	 *   - source = ancestor id   → derived inherited row (inherited=true, sourceDocumentId set,
	 *                              immutable — the frontend renders it read-only).
	 *
	 * @return array<int, array{subjectCode: string, level: string, scope: string, inherited: bool, sourceDocumentId: int|null}>
	 */
	public static function getDocumentPermissions(int $documentId): array
	{
		if ($documentId <= 0)
		{
			return [];
		}

		$accessItems = DocumentAccessTable::getList([
			'select' => ['SUBJECT_CODE', 'LEVEL', 'SOURCE_DOCUMENT_ID'],
			'filter' => [
				'=DOCUMENT_ID' => $documentId,
				'!=SUBJECT_CODE' => '*',
			],
			'order' => ['SUBJECT_CODE' => 'ASC', 'SOURCE_DOCUMENT_ID' => 'ASC'],
		])->fetchCollection();

		$rows = $accessItems->getAll();

		// An inherited grant cannot be edited here — only on its source document. Naming that source
		// is what makes the read-only tag actionable: without it a moderator sees a person they cannot
		// remove and no hint where to go. Safe to expose: derived rows are only ever materialised
		// within one collection, and reading permissions already requires MODERATE on it.
		$sourceIds = [];
		foreach ($rows as $item)
		{
			$source = (int)$item->getSourceDocumentId();
			if ($source !== self::SOURCE_NONE && $source !== $documentId)
			{
				$sourceIds[$source] = true;
			}
		}
		$sourceTitles = self::resolveDocumentTitles(array_keys($sourceIds));

		return array_map(static function ($item) use ($documentId, $sourceTitles): array {
			$source = (int)$item->getSourceDocumentId();
			$inherited = $source !== self::SOURCE_NONE && $source !== $documentId;

			return [
				'subjectCode' => (string)$item->getSubjectCode(),
				'level' => self::levelToCode((int)$item->getLevel()),
				'scope' => $source === $documentId ? self::SCOPE_SUBTREE : self::SCOPE_DOCUMENT,
				'inherited' => $inherited,
				'sourceDocumentId' => $inherited ? $source : null,
				'sourceDocumentTitle' => $inherited ? ($sourceTitles[$source] ?? '') : null,
			];
		}, $rows);
	}

	/**
	 * @param int[] $documentIds
	 * @return array<int, string> documentId => title
	 */
	private static function resolveDocumentTitles(array $documentIds): array
	{
		if (empty($documentIds))
		{
			return [];
		}

		$titles = [];
		foreach (array_chunk($documentIds, CollectionAccessService::QUERY_CHUNK_SIZE) as $chunk)
		{
			$rows = DocumentTable::query()
				->setSelect(['ID', 'TITLE'])
				->whereIn('ID', $chunk)
				->fetchAll()
			;
			foreach ($rows as $row)
			{
				$titles[(int)$row['ID']] = (string)($row['TITLE'] ?? '');
			}
		}

		return $titles;
	}

	/**
	 * @param array<int, array{id: int, collectionId: int}> $documents
	 * @return array<int, int> documentId => effective level
	 */
	public static function batchGetEffectiveLevels(array $documents, array $accessCodes, ?int $userId): array
	{
		if (empty($documents))
		{
			return [];
		}

		$userId = (int)$userId;
		$documentIds = [];
		$collectionIds = [];
		foreach ($documents as $doc)
		{
			$docId = (int)($doc['id'] ?? 0);
			$colId = (int)($doc['collectionId'] ?? 0);
			if ($docId <= 0)
			{
				continue;
			}
			$documentIds[] = $docId;
			if ($colId > 0)
			{
				$collectionIds[$colId] = true;
			}
		}

		if (empty($documentIds))
		{
			return [];
		}

		// Portal admins have full access to every document; grant the top level so any
		// requiredLevel check (VIEW..MODERATE) passes. This is the only caller path that
		// does not short-circuit admin before calling — the bulk aggregator relies on it;
		// every other caller (EntitySelector, mention/notification resolvers) already
		// returns early for admins and never reaches this branch.
		if ($userId > 0 && self::isPortalAdmin($userId))
		{
			return array_fill_keys($documentIds, CollectionAccessService::LEVEL_MODERATE);
		}

		$codes = array_values(array_unique(array_filter([
			...$accessCodes,
			$userId > 0 ? ('U' . $userId) : null,
		], static fn($code) => is_string($code) && $code !== '' && $code !== '*')));

		$documentLevels = [];
		if (!empty($codes))
		{
			$query = DocumentAccessTable::query()
				->setSelect(['DOCUMENT_ID', 'SUBJECT_CODE', 'LEVEL', 'SOURCE_DOCUMENT_ID'])
				->whereIn('DOCUMENT_ID', $documentIds)
				->whereIn('SUBJECT_CODE', $codes)
				->exec()
			;

			$rowsByDoc = [];
			while ($row = $query->fetch())
			{
				$docId = (int)$row['DOCUMENT_ID'];
				$rowsByDoc[$docId][] = [
					'subject' => (string)$row['SUBJECT_CODE'],
					'level' => (int)$row['LEVEL'],
					'source' => (int)$row['SOURCE_DOCUMENT_ID'],
				];
			}

			// Reuse the ALG-01 reducer so the batch path stays byte-for-byte identical to getDocumentLevel().
			$personalSubjectCode = $userId > 0 ? self::personalPrecedenceCode(['U' . $userId]) : null;
			foreach ($documentIds as $docId)
			{
				$documentLevels[$docId] = self::reduceDocumentLevel($rowsByDoc[$docId] ?? [], $personalSubjectCode);
			}
		}

		$templateLevels = self::batchTemplateLevels($documents, $userId);

		$collectionLevels = [];
		if (!empty($collectionIds) && !empty($accessCodes))
		{
			$collectionLevels = CollectionAccessService::batchGetUserLevels(
				array_keys($collectionIds),
				array_values(array_unique([...$accessCodes, '*'])),
			);
		}

		$result = [];
		foreach ($documents as $doc)
		{
			$docId = (int)($doc['id'] ?? 0);
			$colId = (int)($doc['collectionId'] ?? 0);
			if ($docId <= 0)
			{
				continue;
			}
			if (TemplatesCollection::isTemplates($colId))
			{
				$result[$docId] = $templateLevels[$docId] ?? self::LEVEL_NONE;

				continue;
			}
			$docLevel = $documentLevels[$docId] ?? self::LEVEL_NONE;
			$colLevel = $collectionLevels[$colId] ?? self::LEVEL_NONE;
			$result[$docId] = max($docLevel, $colLevel);
		}

		return $result;
	}

	/**
	 * {@see templateLevel()} for the templates among the documents, in one query.
	 *
	 * @param array<int, array{id: int, collectionId: int}> $documents
	 * @return array<int, int> template id => level
	 */
	private static function batchTemplateLevels(array $documents, int $userId): array
	{
		$templateIds = [];
		foreach ($documents as $doc)
		{
			$docId = (int)($doc['id'] ?? 0);
			if ($docId > 0 && TemplatesCollection::isTemplates((int)($doc['collectionId'] ?? 0)))
			{
				$templateIds[] = $docId;
			}
		}
		if ($templateIds === [] || $userId <= 0 || !Feature::isEnabled(Templates::class))
		{
			return [];
		}

		$levels = [];
		$rows = TemplateTable::query()
			->setSelect(['DOCUMENT_ID', 'OWNER_ID', 'IS_PUBLIC'])
			->whereIn('DOCUMENT_ID', array_values(array_unique($templateIds)))
			->fetchAll()
		;
		foreach ($rows as $row)
		{
			$levels[(int)$row['DOCUMENT_ID']] = self::templateLevelOf(
				$userId,
				(int)$row['OWNER_ID'],
				TemplateAccessWriter::flag($row['IS_PUBLIC']),
			);
		}

		return $levels;
	}

	public static function deleteByDocumentId(int $documentId): Result
	{
		$result = new Result();

		if ($documentId <= 0)
		{
			return $result;
		}

		DocumentAccessTable::deleteByFilter(['=DOCUMENT_ID' => $documentId]);
		self::$userHasAnyGrantCache = null;
		SearchCache::invalidateWindows();

		return $result;
	}

	/**
	 * @param int[] $documentIds
	 */
	public static function deleteByDocumentIds(array $documentIds): void
	{
		$normalized = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
		if (empty($normalized))
		{
			return;
		}

		DocumentAccessTable::deleteByFilter(['=DOCUMENT_ID' => $normalized]);
		self::$userHasAnyGrantCache = null;
		SearchCache::invalidateWindows();
	}

	public static function userHasAnyGrant(array $accessCodes): bool
	{
		$codes = array_values(array_unique(array_filter(
			$accessCodes,
			static fn($code) => is_string($code) && $code !== '' && $code !== '*',
		)));

		if (empty($codes))
		{
			return false;
		}

		$cacheKey = implode('|', $codes);
		if (isset(self::$userHasAnyGrantCache[$cacheKey]))
		{
			return self::$userHasAnyGrantCache[$cacheKey];
		}

		$has = DocumentAccessTable::query()
			->setSelect(['ID'])
			->whereIn('SUBJECT_CODE', $codes)
			->where('LEVEL', '>=', self::LEVEL_VIEW)
			->setLimit(1)
			->fetch() !== false
		;

		if (self::$userHasAnyGrantCache === null)
		{
			self::$userHasAnyGrantCache = [];
		}
		self::$userHasAnyGrantCache[$cacheKey] = $has;

		return $has;
	}

	public static function clearRequestCache(): void
	{
		self::$userHasAnyGrantCache = null;
		self::$collectionStateCache = [];
		self::$documentKindCache = [];
		self::$templateOwnerCache = [];
		self::$templatePublicCache = [];
	}

	/**
	 * The state of one knowledge base is resolved once per request. A request that changes it has to
	 * say so, or everything asked afterwards answers by the state the base had at the start: a REST
	 * batch that deletes a base and then writes into it is a single request.
	 */
	public static function forgetCollectionState(int $collectionId): void
	{
		unset(self::$collectionStateCache[$collectionId]);
	}

	/**
	 * Returns ids of documents accessible to the user purely via document-level grants
	 * (no collection-level VIEW or higher), ordered by ID DESC for cursor pagination.
	 *
	 * @param array<int, string> $accessCodes
	 * @param array{id: int}|null $afterCursor
	 * @return array{ids: int[], nextCursor: array{id: int}|null}
	 */
	public static function listSharedWithMeIds(array $accessCodes, int $limit, ?array $afterCursor = null): array
	{
		// A portal administrator sees every collection in full, so the "shared with me"
		// section (document-level grants only) is empty for them.
		if (PortalAdmin::isCurrentUserAdmin())
		{
			return ['ids' => [], 'nextCursor' => null];
		}

		$limit = max(1, min(200, $limit));

		$codesPersonal = array_values(array_unique(array_filter(
			$accessCodes,
			static fn($code) => is_string($code) && $code !== '' && $code !== '*',
		)));

		if (empty($codesPersonal))
		{
			return ['ids' => [], 'nextCursor' => null];
		}

		$collectionLevels = CollectionAccessService::getAllUserLevels($accessCodes)['effective'] ?? [];
		$accessibleCollectionIds = [];
		foreach ($collectionLevels as $cid => $level)
		{
			if ((int)$level >= CollectionAccessService::LEVEL_VIEW)
			{
				$accessibleCollectionIds[] = (int)$cid;
			}
		}

		$query = DocumentTable::query()
			->setSelect(['ID'])
			->where('IS_ARCHIVED', 'N')
			// Trashed documents belong to the recycle bin locus, not to this listing — the same
			// exclusion the archive listing and the accessible tree apply.
			->whereNull('RECYCLE_BIN.ID')
			->where(self::buildDocumentGrantFilter('ID', $codesPersonal))
			->addOrder('ID', 'DESC')
			->setLimit($limit + 1)
		;
		(new ArticleFilter())->applyExclusion($query);

		if (!empty($accessibleCollectionIds))
		{
			$query->whereNotIn('COLLECTION_ID', $accessibleCollectionIds);
		}

		$afterId = isset($afterCursor['id']) ? (int)$afterCursor['id'] : 0;
		if ($afterId > 0)
		{
			$query->where('ID', '<', $afterId);
		}

		$ids = [];
		$result = $query->exec();
		while ($row = $result->fetch())
		{
			$ids[] = (int)$row['ID'];
		}

		$nextCursor = null;
		if (count($ids) > $limit)
		{
			$ids = array_slice($ids, 0, $limit);
			$nextCursor = ['id' => end($ids)];
		}

		return ['ids' => $ids, 'nextCursor' => $nextCursor];
	}

	/**
	 * Visibility predicate for a document reached through document-level grants, as an ORM
	 * condition tree — the single source of truth for every query that asks it (/shared/ listing,
	 * archive listing, search filter). Keeping one builder is not cosmetic: a second copy could drift
	 * and make one surface show what another hides.
	 *
	 *   inherited positive OR personal positive OR group positive without a group deny or personal deny,
	 *
	 * where "personal" is the code {@see personalPrecedenceCode()} picks; without one every code is a
	 * group code and the formula is inherited positive OR (explicit positive AND NOT explicit deny).
	 *
	 * The OR-structure is load-bearing, not a conjunction: an inherited positive grant must win even
	 * when a local explicit none exists (inheritance is hard per ADR), so the deny sub-query
	 * constrains ONLY the explicit branch. Agrees with {@see reduceDocumentLevel()} on the
	 * "at least VIEW?" question, which is all a listing needs.
	 *
	 * @param string $documentField document-id field of the OUTER query ('ID' on documents,
	 *                              'DOCUMENT_ID' on the search index)
	 * @param string[] $codesPersonal access codes without '*' (a '*' row is a collection policy,
	 *                                never a document grant)
	 */
	public static function buildDocumentGrantFilter(string $documentField, array $codesPersonal): ConditionTree
	{
		$personalSubjectCode = self::personalPrecedenceCode($codesPersonal);
		$sharedCodes = $personalSubjectCode === null
			? $codesPersonal
			: array_values(array_diff($codesPersonal, [$personalSubjectCode]));

		$filter = Query::filter()->logic('or')
			->whereIn(
				$documentField,
				DocumentAccessTable::query()
					->setSelect(['DOCUMENT_ID'])
					->whereIn('SUBJECT_CODE', $codesPersonal)
					->where('SOURCE_DOCUMENT_ID', '!=', self::SOURCE_NONE)
					->where('LEVEL', '>=', self::LEVEL_VIEW),
			)
		;

		if ($personalSubjectCode !== null)
		{
			$filter->whereIn(
				$documentField,
				DocumentAccessTable::query()
					->setSelect(['DOCUMENT_ID'])
					->where('SUBJECT_CODE', $personalSubjectCode)
					->where('SOURCE_DOCUMENT_ID', self::SOURCE_NONE)
					->where('LEVEL', '>=', self::LEVEL_VIEW),
			);
		}

		if ($sharedCodes !== [])
		{
			$sharedFilter = Query::filter()
				->whereIn(
					$documentField,
					DocumentAccessTable::query()
						->setSelect(['DOCUMENT_ID'])
						->whereIn('SUBJECT_CODE', $sharedCodes)
						->where('SOURCE_DOCUMENT_ID', self::SOURCE_NONE)
						->where('LEVEL', '>=', self::LEVEL_VIEW),
				)
				->whereNotIn(
					$documentField,
					DocumentAccessTable::query()
						->setSelect(['DOCUMENT_ID'])
						->whereIn('SUBJECT_CODE', $sharedCodes)
						->where('SOURCE_DOCUMENT_ID', self::SOURCE_NONE)
						->where('LEVEL', self::LEVEL_NONE),
				)
			;
			if ($personalSubjectCode !== null)
			{
				$sharedFilter->whereNotIn(
					$documentField,
					DocumentAccessTable::query()
						->setSelect(['DOCUMENT_ID'])
						->where('SUBJECT_CODE', $personalSubjectCode)
						->where('SOURCE_DOCUMENT_ID', self::SOURCE_NONE)
						->where('LEVEL', self::LEVEL_NONE),
				);
			}
			$filter->where($sharedFilter);
		}

		return $filter;
	}

	/**
	 * Which of these documents the viewer holds a grant of their own on.
	 *
	 * Asked by the surfaces that draw something ABOUT a document the viewer reached without holding
	 * its knowledge base - the path above a search hit, first of all. A grant is inherited downwards,
	 * so the answer over a chain of ancestors is its lower part, and the part above it is what the
	 * viewer is not allowed to learn the names of.
	 *
	 * @param int[] $documentIds
	 * @param string[] $codesPersonal access codes without '*'
	 * @return array<int, true> the granted ids, as a lookup
	 */
	public static function filterGrantedDocumentIds(array $documentIds, array $codesPersonal): array
	{
		$documentIds = array_values(array_unique(array_filter(
			array_map('intval', $documentIds),
			static fn(int $id): bool => $id > 0,
		)));
		if (empty($documentIds) || empty($codesPersonal))
		{
			return [];
		}

		$rows = DocumentTable::query()
			->setSelect(['ID'])
			->whereIn('ID', $documentIds)
			->where(self::buildDocumentGrantFilter('ID', $codesPersonal))
			->fetchAll()
		;

		$granted = [];
		foreach ($rows as $row)
		{
			$granted[(int)$row['ID']] = true;
		}

		return $granted;
	}

	/**
	 * Full visibility predicate of a LISTING: the document-grant core above OR the
	 * collection-VIEW branch. This is what list queries put in their WHERE instead of fetching a
	 * window and dropping rows in PHP afterwards; the caller supplies the two field names of its
	 * own query, so the same builder serves backlinks (SOURCE_ID / SOURCE.COLLECTION_ID) and
	 * favorites (DOCUMENT.ID / DOCUMENT.COLLECTION_ID over a joined document).
	 *
	 * Collection visibility stays a flat id list resolved in PHP by
	 * {@see CollectionAccessService::getAllUserLevels()} — it already folds the '*' policy and the
	 * max(personal, policy) rule, and re-expressing that in SQL would be the second copy this
	 * builder exists to prevent.
	 *
	 * FAIL-CLOSED, and not incidentally: ConditionTree::whereIn() SKIPS the condition entirely when
	 * given an empty array, so calling the core with no personal codes would silently drop the
	 * SUBJECT_CODE restriction inside its sub-queries and turn the predicate into "anything anyone
	 * was ever granted". Both branches are therefore added only when they have input, and a
	 * predicate with no branches at all must be false rather than empty - an empty ConditionTree
	 * means "no conditions", i.e. everything. The PHP path this replaces behaves the same way
	 * ({@see batchGetEffectiveLevels()} yields no levels without codes).
	 *
	 * Portal admins are NOT handled here: the caller skips the predicate for them, because what an
	 * admin may see is a per-surface decision (backlinks and favorites show everything, /shared/
	 * shows nothing).
	 *
	 * The state of the knowledge base gates the whole predicate and is not part of its OR:
	 * a personal grant on a document is worthless once the base it lives in is gone. Deletion no
	 * longer removes the base row, so it is the state gate below - not the missing row - that makes
	 * the grant worthless while the base is in the recycle bin.
	 * The allowance is the caller's decision and the default is closed - a surface whose job is to
	 * show archived content asks for it by name.
	 *
	 * @param string $documentField document-id field of the OUTER query
	 * @param string $collectionField collection-id field of the OUTER query
	 * @param string[] $codesPersonal access codes without '*'
	 * @param int[] $accessibleCollectionIds collections the user holds VIEW+ on
	 * @param string[] $allowStates self::STATE_* the caller lets through on top of the live state
	 */
	public static function buildListVisibilityFilter(
		string $documentField,
		string $collectionField,
		array $codesPersonal,
		array $accessibleCollectionIds,
		array $allowStates = [],
	): ConditionTree
	{
		$filter = Query::filter()->logic('or');
		$hasBranch = false;

		if (!empty($codesPersonal))
		{
			$filter->where(self::buildDocumentGrantFilter($documentField, $codesPersonal));
			$hasBranch = true;
		}

		if (!empty($accessibleCollectionIds))
		{
			$filter->whereIn($collectionField, $accessibleCollectionIds);
			$hasBranch = true;
		}

		if (!$hasBranch)
		{
			// Deliberately unsatisfiable: ids are always positive, so this yields an empty page for
			// a user with neither codes nor collections. NULL (a LEFT JOIN miss) compares false too.
			return Query::filter()->where($documentField, '<', 0);
		}

		$stateGate = self::buildCollectionStateFilter($collectionField, $allowStates);

		return $stateGate === null
			? $filter
			: Query::filter()->where($filter)->where($stateGate)
		;
	}

	/**
	 * The state half of the predicate: knowledge bases the caller lets through, as a
	 * sub-query rather than a list of ids - the set is bounded by the portal, not by the page, and
	 * the columns it reads are indexed.
	 *
	 * Public because not every list is built through {@see buildListVisibilityFilter()}: the search
	 * assembles its own ACL condition over the index table and needs the same gate on top of it.
	 *
	 * @param string[] $allowStates
	 * @return ConditionTree|null null when every state is allowed and the gate is a no-op
	 */
	public static function buildCollectionStateFilter(string $collectionField, array $allowStates): ?ConditionTree
	{
		$allowArchived = in_array(self::STATE_ARCHIVED, $allowStates, true);
		$allowTrashed = in_array(self::STATE_TRASHED, $allowStates, true);
		if ($allowArchived && $allowTrashed)
		{
			return null;
		}

		$subQuery = CollectionTable::query()->setSelect(['ID']);
		if (!$allowArchived)
		{
			$subQuery->where('IS_ARCHIVED', 'N');
		}
		if (!$allowTrashed)
		{
			$subQuery->whereNull('TRASHED_AT');
		}

		return Query::filter()->whereIn($collectionField, $subQuery);
	}

	/**
	 * The same gate for a single knowledge base. A base that does not exist is not a state
	 * and is left to the caller: "no row" and "deleted" stopped being the same thing.
	 *
	 * The recycle bin is closed by default just like the archive: a base lying there keeps its row
	 * and its ACL, so without this branch every grant would keep working inside a deleted base.
	 *
	 * @param string[] $allowStates
	 */
	public static function collectionStateAllowed(int $collectionId, array $allowStates): bool
	{
		if ($collectionId <= 0)
		{
			return true;
		}

		$state = self::resolveCollectionState($collectionId);
		if ($state === null)
		{
			return true;
		}

		if ($state['archived'] && !in_array(self::STATE_ARCHIVED, $allowStates, true))
		{
			return false;
		}

		return !$state['trashed'] || in_array(self::STATE_TRASHED, $allowStates, true);
	}

	/**
	 * States of many knowledge bases in one read, for a caller that is about to ask the gate above
	 * about each of them. The gate itself reads a base at a time - which is right for one document
	 * and wrong for a page of sections, where it turned into a query per base.
	 *
	 * @param int[] $collectionIds
	 */
	public static function primeCollectionStates(array $collectionIds): void
	{
		$missing = [];
		foreach ($collectionIds as $id)
		{
			$id = (int)$id;
			if ($id > 0 && !array_key_exists($id, self::$collectionStateCache))
			{
				$missing[$id] = true;
			}
		}
		if (empty($missing))
		{
			return;
		}

		$rows = CollectionTable::query()
			->setSelect(['ID', 'IS_ARCHIVED', 'TRASHED_AT'])
			->whereIn('ID', array_keys($missing))
			->fetchAll()
		;
		foreach ($rows as $row)
		{
			$id = (int)$row['ID'];
			unset($missing[$id]);
			self::$collectionStateCache[$id] = self::stateRow($row);
		}
		// A base with no row is remembered as such: otherwise the gate would read it again, one
		// query per base, which is what this method exists to avoid.
		foreach (array_keys($missing) as $id)
		{
			self::$collectionStateCache[$id] = null;
		}
	}

	/**
	 * @return array{archived: bool, trashed: bool}|null null when there is no such knowledge base
	 */
	private static function resolveCollectionState(int $collectionId): ?array
	{
		if (array_key_exists($collectionId, self::$collectionStateCache))
		{
			return self::$collectionStateCache[$collectionId];
		}

		$row = CollectionTable::query()
			->setSelect(['ID', 'IS_ARCHIVED', 'TRASHED_AT'])
			->where('ID', $collectionId)
			->setLimit(1)
			->fetch()
		;
		if ($row === false)
		{
			return self::$collectionStateCache[$collectionId] = null;
		}

		return self::$collectionStateCache[$collectionId] = self::stateRow($row);
	}

	/**
	 * @param array<string, mixed> $row
	 * @return array{archived: bool, trashed: bool}
	 */
	private static function stateRow(array $row): array
	{
		return [
			'archived' => ($row['IS_ARCHIVED'] ?? 'N') === 'Y',
			'trashed' => ($row['TRASHED_AT'] ?? null) !== null,
		];
	}

	/**
	 * State of one knowledge base, read once per request. The gates above answer yes or no; this is
	 * for a caller that has to tell live from archived and from trashed.
	 *
	 * @return array{archived: bool, trashed: bool}|null null when there is no such knowledge base
	 */
	public static function collectionState(int $collectionId): ?array
	{
		return $collectionId > 0 ? self::resolveCollectionState($collectionId) : null;
	}

	/**
	 * Whether the knowledge base is there to be worked with at all: the row is present and the base
	 * is not in the recycle bin. Replaces the presence check everywhere presence used to mean
	 * exactly this - deletion no longer takes the row away.
	 *
	 * A caller that has to tell a base that never existed from a deleted one asks
	 * {@see collectionState()} instead: that difference is what an orphan is.
	 */
	public static function isCollectionAlive(int $collectionId): bool
	{
		if ($collectionId <= 0)
		{
			return false;
		}

		$state = self::resolveCollectionState($collectionId);

		return $state !== null && !$state['trashed'];
	}

	/**
	 * Access codes minus '*': a '*' row is a collection policy, never a document grant. Feeds the
	 * $codesPersonal argument above.
	 *
	 * @param array<int, string> $accessCodes
	 * @return array<int, string>
	 */
	public static function personalCodes(array $accessCodes): array
	{
		return array_values(array_filter(
			$accessCodes,
			static fn($code): bool => is_string($code) && $code !== '' && $code !== '*',
		));
	}

	/**
	 * Codes the stream of personal grants of the document list runs on, resolved in one place
	 * because two callers deciding it apart is how one surface starts answering what another hides.
	 *
	 * Empty for a portal administrator: every base is theirs already, so the stream would name the
	 * same documents the stream of bases has just named - the same reason /shared/ is empty for
	 * them ({@see listSharedWithMeIds()}).
	 *
	 * @return string[]
	 */
	public static function personalGrantStreamCodes(int $userId): array
	{
		if ($userId <= 0 || self::isPortalAdmin($userId))
		{
			return [];
		}

		return self::personalCodes(CollectionAccessService::buildUserAccessCodes($userId));
	}

	/**
	 * Collections of the given level map the user may read. Feeds the $accessibleCollectionIds
	 * argument above.
	 *
	 * Lives next to the predicate rather than in each caller: the VIEW threshold is what decides
	 * whether a whole knowledge base shows up in a list, and two copies of it would eventually be
	 * raised in one place only.
	 *
	 * A base in the recycle bin drops out here and not in the level map: the map has to keep saying
	 * that the user still moderates it, because that is what the card of the base in the bin is
	 * granted by. The recycle-bin paths therefore take the map directly and skip this method.
	 *
	 * @param array<int|string, int|string> $collectionLevels collectionId => effective level, as
	 *        {@see CollectionAccessService::getAllUserLevels()} returns under 'effective'
	 * @return int[]
	 */
	public static function accessibleCollectionIds(array $collectionLevels): array
	{
		$ids = [];
		foreach ($collectionLevels as $collectionId => $level)
		{
			if ((int)$level >= CollectionAccessService::LEVEL_VIEW)
			{
				$ids[] = (int)$collectionId;
			}
		}

		if (empty($ids))
		{
			return [];
		}

		$trashed = array_flip((new CollectionRepository())->filterTrashedIds($ids));

		return array_values(array_filter($ids, static fn(int $id): bool => !isset($trashed[$id])));
	}

	/**
	 * Returns ids of archived documents accessible to the user via either collection-VIEW
	 * or a document-level grant; respects NONE-overrides on the document.
	 * Ordered by (ARCHIVED_AT DESC, ID DESC) using a composite cursor.
	 *
	 * @param array<int, string> $accessCodes
	 * @param array{archivedAt: string, id: int}|null $afterCursor
	 * @return array{ids: int[], nextCursor: array{archivedAt: string, id: int}|null}
	 */
	public static function listArchivedIdsForUser(array $accessCodes, int $limit, ?array $afterCursor = null): array
	{
		$limit = max(1, min(200, $limit));

		$isAdmin = (bool)PortalAdmin::isCurrentUserAdmin();

		$codesPersonal = array_values(array_unique(array_filter(
			$accessCodes,
			static fn($code) => is_string($code) && $code !== '' && $code !== '*',
		)));

		$accessibleCollectionIds = [];
		if (!$isAdmin)
		{
			$collectionLevels = CollectionAccessService::getAllUserLevels($accessCodes)['effective'] ?? [];
			$accessibleCollectionIds = self::accessibleCollectionIds($collectionLevels);

			if (empty($codesPersonal) && empty($accessibleCollectionIds))
			{
				return ['ids' => [], 'nextCursor' => null];
			}
		}

		$query = DocumentTable::query()
			->setSelect(['ID', 'ARCHIVED_AT'])
			->where('IS_ARCHIVED', 'Y')
			->whereNotNull('ARCHIVED_AT')
			->whereNull('RECYCLE_BIN.ID')
			// The archive of a base in the bin went to the bin with it; the gate also closes the
			// personal-grant branch below, which the id list alone would leave open.
			->where(self::buildCollectionStateFilter('COLLECTION_ID', [self::STATE_ARCHIVED]))
		;
		(new ArticleFilter())->applyExclusion($query);

		if (!$isAdmin)
		{
			$accessFilter = Query::filter()->logic('or');
			if (!empty($accessibleCollectionIds))
			{
				$accessFilter->whereIn('COLLECTION_ID', $accessibleCollectionIds);
			}
			if (!empty($codesPersonal))
			{
				$accessFilter->where(self::buildDocumentGrantFilter('ID', $codesPersonal));
			}
			$query->where($accessFilter);
		}

		$cursorId = isset($afterCursor['id']) ? (int)$afterCursor['id'] : 0;
		$cursorAtRaw = is_string($afterCursor['archivedAt'] ?? null) ? $afterCursor['archivedAt'] : '';
		if ($cursorId > 0 && $cursorAtRaw !== '')
		{
			$cursorAt = DateTime::createFromPhp(new \DateTime($cursorAtRaw));
			$query->where(Query::filter()->logic('or')
				->where('ARCHIVED_AT', '<', $cursorAt)
				->where(Query::filter()
					->where('ARCHIVED_AT', $cursorAt)
					->where('ID', '<', $cursorId),
				),
			);
		}

		$query
			->addOrder('ARCHIVED_AT', 'DESC')
			->addOrder('ID', 'DESC')
			->setLimit($limit + 1)
		;

		$rows = [];
		$result = $query->exec();
		while ($row = $result->fetch())
		{
			$archivedAt = $row['ARCHIVED_AT'];
			if ($archivedAt instanceof DateTime)
			{
				$archivedAtSql = $archivedAt->format('Y-m-d H:i:s');
			}
			elseif ($archivedAt !== null && $archivedAt !== '')
			{
				$archivedAtSql = (string)$archivedAt;
			}
			else
			{
				$archivedAtSql = '';
			}
			$rows[] = [
				'id' => (int)$row['ID'],
				'archivedAt' => $archivedAtSql,
			];
		}

		$nextCursor = null;
		if (count($rows) > $limit)
		{
			$rows = array_slice($rows, 0, $limit);
			$last = end($rows);
			$nextCursor = ['archivedAt' => $last['archivedAt'], 'id' => $last['id']];
		}

		$ids = array_map(static fn(array $row): int => $row['id'], $rows);

		return ['ids' => $ids, 'nextCursor' => $nextCursor];
	}

	/**
	 * Returns all archived document ids whose collection grants the user MANAGE-level.
	 * No pagination — used by RestoreAllArchivedDocumentsCommand only.
	 *
	 * @return int[]
	 */
	public static function listArchivedIdsForUserWithManageAccess(int $userId): array
	{
		if ($userId <= 0)
		{
			return [];
		}

		$stateGate = self::buildCollectionStateFilter('COLLECTION_ID', [self::STATE_ARCHIVED]);

		if (PortalAdmin::isAdmin($userId))
		{
			$query = DocumentTable::query()
				->setSelect(['ID'])
				->where('IS_ARCHIVED', 'Y')
				->whereNull('RECYCLE_BIN.ID')
				->where($stateGate)
			;
			(new ArticleFilter())->applyExclusion($query);

			return array_map(static fn(array $row): int => (int)$row['ID'], $query->fetchAll());
		}

		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);

		$collectionLevels = CollectionAccessService::getAllUserLevels($accessCodes)['effective'] ?? [];
		$manageCollectionIds = [];
		foreach ($collectionLevels as $cid => $level)
		{
			if ((int)$level >= CollectionAccessService::LEVEL_MANAGE)
			{
				$manageCollectionIds[] = (int)$cid;
			}
		}

		if (empty($manageCollectionIds))
		{
			return [];
		}

		$query = DocumentTable::query()
			->setSelect(['ID'])
			->where('IS_ARCHIVED', 'Y')
			->whereIn('COLLECTION_ID', $manageCollectionIds)
			->whereNull('RECYCLE_BIN.ID')
			->where($stateGate)
		;
		(new ArticleFilter())->applyExclusion($query);

		return array_map(static fn(array $row): int => (int)$row['ID'], $query->fetchAll());
	}

	public static function isPortalAdmin(int $userId): bool
	{
		return PortalAdmin::isAdmin($userId);
	}

	/**
	 * Returns recycleBinIds visible to the user, paginated by composite cursor (TRASHED_AT DESC, ID DESC).
	 * A row is visible when the user is admin, or:
	 *   - DOCUMENT.COLLECTION_ID is in the user's accessible-collection list (VIEW+) on a live collection, OR
	 *   - the source collection no longer exists AND user is TRASHED_BY or DOCUMENT.CREATED_BY (orphan).
	 *
	 * @param array<int, string> $accessCodes
	 * @param array{trashedAt: string, recycleBinId: int}|null $afterCursor
	 * @return array{ids: int[], nextCursor: array{trashedAt: string, recycleBinId: int}|null}
	 */
	public static function listRecycleBinRecordsForUser(int $userId, array $accessCodes, int $limit, ?array $afterCursor = null): array
	{
		if ($userId <= 0)
		{
			return ['ids' => [], 'nextCursor' => null];
		}

		$limit = max(1, min(200, $limit));
		$fetchLimit = $limit + 1;

		$isAdmin = self::isPortalAdmin($userId);

		// Raw on purpose: {@see accessibleCollectionIds()} drops bases that are in the bin, which is
		// what every other listing needs and the one thing the bin itself must not do.
		$accessibleCollectionIds = [];
		if (!$isAdmin)
		{
			$collectionLevels = CollectionAccessService::getAllUserLevels($accessCodes)['effective'] ?? [];
			foreach ($collectionLevels as $cid => $level)
			{
				if ((int)$level >= CollectionAccessService::LEVEL_VIEW)
				{
					$accessibleCollectionIds[] = (int)$cid;
				}
			}
		}

		$rows = (new RecycleBinRepository())->listVisible(
			$isAdmin ? null : $userId,
			$accessibleCollectionIds,
			$afterCursor,
			$fetchLimit,
		);

		$nextCursor = null;
		if (count($rows) > $limit)
		{
			$rows = array_slice($rows, 0, $limit);
			$last = end($rows);
			$nextCursor = ['trashedAt' => $last['trashedAt'], 'recycleBinId' => $last['id']];
		}

		$ids = array_map(static fn(array $row): int => $row['id'], $rows);

		return ['ids' => $ids, 'nextCursor' => $nextCursor];
	}

	/**
	 * Visibility gate for trashed documents (controller getAction, mapping).
	 * Aligned with listVisible:
	 *   - admin → true
	 *   - the base of the document is live -> user must have VIEW+ on it (authorship/trashedBy alone
	 *     is not enough; revoking VIEW must hide the trashed document)
	 *   - the base itself is in the bin -> MODERATE+ on it, the single right that governs the base
	 *     as a whole; a grant on one document inside it, and authorship of it, grant nothing
	 *   - no base at all (orphan) -> trashedBy or document.createdBy may see it.
	 *
	 * "No row" is the only orphan there is: a base in the bin keeps its row, so a document either
	 * has a base - live, archived or trashed - or has none at all.
	 */
	public static function canViewInRecycleBin(int $userId, RecycleBinRecord $record): bool
	{
		if ($userId <= 0 || self::isSwitchedOffTemplate($record->getDocumentId()))
		{
			return false;
		}

		if (self::isPortalAdmin($userId))
		{
			return true;
		}

		$meta = self::resolveDocumentMeta($record->getDocumentId());
		if ($meta === null)
		{
			return false;
		}

		$collectionId = $meta['collectionId'];
		if (TemplatesCollection::isTemplates($collectionId))
		{
			return $meta['createdBy'] === $userId;
		}

		$state = self::collectionState($collectionId);

		if ($state === null)
		{
			return $record->getTrashedBy() === $userId || $meta['createdBy'] === $userId;
		}

		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);
		$levels = CollectionAccessService::getAllUserLevels($accessCodes)['effective'] ?? [];
		$threshold = $state['trashed']
			? CollectionAccessService::LEVEL_MODERATE
			: CollectionAccessService::LEVEL_VIEW
		;

		return ((int)($levels[$collectionId] ?? 0)) >= $threshold;
	}

	public static function canRestoreFromRecycleBin(int $userId, RecycleBinRecord $record): bool
	{
		if ($userId <= 0 || self::isSwitchedOffTemplate($record->getDocumentId()))
		{
			return false;
		}

		if (self::isPortalAdmin($userId))
		{
			return true;
		}

		$meta = self::resolveDocumentMeta($record->getDocumentId());
		if ($meta === null)
		{
			return false;
		}

		$collectionId = $meta['collectionId'];
		if (TemplatesCollection::isTemplates($collectionId))
		{
			return $meta['createdBy'] === $userId;
		}

		$state = self::collectionState($collectionId);
		if ($state === null)
		{
			// orphan - no base at all: only the user who trashed it or the document author may restore
			// (target collection is picked separately and re-validated for MANAGE)
			return $record->getTrashedBy() === $userId || $meta['createdBy'] === $userId;
		}

		// A document of a base in the bin does not come back on its own: the base is restored whole,
		// and a document pulled out of it now would be missing from the restored base. The service
		// refuses such a restore, so nothing offers it.
		if ($state['trashed'])
		{
			return false;
		}

		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);
		$levels = CollectionAccessService::getAllUserLevels($accessCodes)['effective'] ?? [];

		return ((int)($levels[$collectionId] ?? 0)) >= CollectionAccessService::LEVEL_MANAGE;
	}

	public static function canHardDeleteFromRecycleBin(int $userId, RecycleBinRecord $record): bool
	{
		if ($userId <= 0 || self::isSwitchedOffTemplate($record->getDocumentId()))
		{
			return false;
		}

		$isAdmin = self::isPortalAdmin($userId);

		$meta = self::resolveDocumentMeta($record->getDocumentId());
		if ($meta === null)
		{
			return $isAdmin;
		}

		$collectionId = $meta['collectionId'];
		if (TemplatesCollection::isTemplates($collectionId))
		{
			return $isAdmin || $meta['createdBy'] === $userId;
		}

		$state = self::collectionState($collectionId);
		if ($state === null)
		{
			return $isAdmin || $record->getTrashedBy() === $userId;
		}

		if ($state['trashed'])
		{
			// A base in the bin is taken away whole, by its own action: a document deleted for good
			// out of it now would be missing from the base restored later (AC-005, AC-015).
			return false;
		}

		if ($isAdmin)
		{
			return true;
		}

		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);
		$levels = CollectionAccessService::getAllUserLevels($accessCodes)['effective'] ?? [];

		return ((int)($levels[$collectionId] ?? 0)) >= CollectionAccessService::LEVEL_MANAGE;
	}

	/**
	 * The one right that governs a knowledge base lying in the recycle bin: seeing its card, opening
	 * it, restoring it and deleting it for good are the same decision, taken on the base as a whole
	 * (unlike a single trashed document, where viewing and restoring part ways). The level map is
	 * read raw on purpose - the base is out of {@see accessibleCollectionIds()} exactly while this
	 * question is worth asking.
	 */
	public static function canManageCollectionInRecycleBin(int $userId, int $collectionId): bool
	{
		if ($userId <= 0 || $collectionId <= 0)
		{
			return false;
		}

		$state = self::collectionState($collectionId);
		if ($state === null || !$state['trashed'])
		{
			return false;
		}

		if (self::isPortalAdmin($userId))
		{
			return true;
		}

		$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);
		$levels = CollectionAccessService::getAllUserLevels($accessCodes)['effective'] ?? [];

		return ((int)($levels[$collectionId] ?? 0)) >= CollectionAccessService::LEVEL_MODERATE;
	}

	/**
	 * Batch ACL computation for recycle-bin listings — replaces N×(canView/canRestore/canHardDelete)
	 * point queries with: 1 SELECT documents + 1 SELECT collections + 1 user-levels rebuild.
	 *
	 * @param RecycleBinRecord[] $records
	 * @return array<int, array{canView: bool, canRestore: bool, canHardDelete: bool}>
	 *         keyed by recycle-bin record ID. Missing keys mean no access.
	 */
	public static function bulkComputeRecycleBinAcl(int $userId, array $records): array
	{
		if ($userId <= 0 || empty($records))
		{
			return [];
		}

		// The admin bypasses the levels, not the state of the base: a document inside a base lying in
		// the bin answers by the same rules for everyone, or the interface would draw an action the
		// service refuses.
		$isAdmin = self::isPortalAdmin($userId);
		$templatesOn = Feature::isEnabled(Templates::class);

		$documentIds = [];
		foreach ($records as $record)
		{
			$documentIds[(int)$record->getDocumentId()] = true;
		}

		$metaById = [];
		if (!empty($documentIds))
		{
			$rows = DocumentTable::query()
				->setSelect(['ID', 'COLLECTION_ID', 'CREATED_BY'])
				->whereIn('ID', array_keys($documentIds))
				->exec()
			;
			while ($row = $rows->fetch())
			{
				$metaById[(int)$row['ID']] = [
					'collectionId' => (int)($row['COLLECTION_ID'] ?? 0),
					'createdBy' => (int)($row['CREATED_BY'] ?? 0),
				];
			}
		}

		$collectionIds = [];
		foreach ($metaById as $meta)
		{
			if ($meta['collectionId'] > 0)
			{
				$collectionIds[$meta['collectionId']] = true;
			}
		}

		$collectionStates = (new CollectionRepository())->getStatesByIds(array_keys($collectionIds));

		$levels = [];
		if (!$isAdmin)
		{
			$accessCodes = CollectionAccessService::buildUserAccessCodes($userId);
			$levels = CollectionAccessService::getAllUserLevels($accessCodes)['effective'] ?? [];
		}

		$out = [];
		foreach ($records as $record)
		{
			$recordId = (int)$record->getId();
			$documentId = (int)$record->getDocumentId();
			$trashedBy = (int)$record->getTrashedBy();
			$meta = $metaById[$documentId] ?? null;

			if ($meta === null)
			{
				$out[$recordId] = $isAdmin
					? ['canView' => true, 'canRestore' => true, 'canHardDelete' => true]
					: ['canView' => false, 'canRestore' => false, 'canHardDelete' => false]
				;

				continue;
			}

			$collectionId = $meta['collectionId'];
			$createdBy = $meta['createdBy'];

			// Nobody holds a level on the system base: a template in the bin is its owner's alone.
			if (TemplatesCollection::isTemplates($collectionId))
			{
				$isOwner = $templatesOn && ($isAdmin || $createdBy === $userId);
				$out[$recordId] = ['canView' => $isOwner, 'canRestore' => $isOwner, 'canHardDelete' => $isOwner];

				continue;
			}

			// Presence of the base, not its archived state: an archived base still owns its
			// documents; only a base gone from the table turns them into orphans.
			$hasCollection = $collectionId > 0 && isset($collectionStates[$collectionId]);
			$isTrashedCollection = $hasCollection && $collectionStates[$collectionId]['isTrashed'];
			$level = $hasCollection ? (int)($levels[$collectionId] ?? 0) : 0;

			if ($isTrashedCollection)
			{
				// Single-threshold branch, the same one the card of the base answers by. Neither
				// restoring nor deleting for good is among them: the base goes back, and away, whole,
				// so a document pulled out of it now would be missing from it afterwards. Both
				// actions belong to the base itself (AC-005, AC-015).
				$out[$recordId] = [
					'canView' => $isAdmin || $level >= CollectionAccessService::LEVEL_MODERATE,
					'canRestore' => false,
					'canHardDelete' => false,
				];

				continue;
			}

			$canView = $isAdmin || ($hasCollection
				? $level >= CollectionAccessService::LEVEL_VIEW
				: ($trashedBy === $userId || $createdBy === $userId));

			$canRestore = $isAdmin || ($hasCollection
				? $level >= CollectionAccessService::LEVEL_MANAGE
				: ($trashedBy === $userId || $createdBy === $userId));

			$canHardDelete = $isAdmin || ($hasCollection
				? $level >= CollectionAccessService::LEVEL_MANAGE
				: $trashedBy === $userId);

			$out[$recordId] = [
				'canView' => $canView,
				'canRestore' => $canRestore,
				'canHardDelete' => $canHardDelete,
			];
		}

		return $out;
	}

	private static function resolveDocumentCollectionId(int $documentId): ?int
	{
		$meta = self::resolveDocumentMeta($documentId);

		return $meta === null ? null : $meta['collectionId'];
	}

	/**
	 * @return array{collectionId: int, createdBy: int}|null
	 */
	private static function resolveDocumentMeta(int $documentId): ?array
	{
		if ($documentId <= 0)
		{
			return null;
		}

		$row = DocumentTable::query()
			->setSelect(['COLLECTION_ID', 'CREATED_BY'])
			->where('ID', $documentId)
			->setLimit(1)
			->fetch()
		;

		if ($row === false)
		{
			return null;
		}

		return [
			'collectionId' => (int)($row['COLLECTION_ID'] ?? 0),
			'createdBy' => (int)($row['CREATED_BY'] ?? 0),
		];
	}

}
