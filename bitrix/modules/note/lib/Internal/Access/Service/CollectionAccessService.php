<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Access\Service;

use Bitrix\Main\Access\AccessCode;
use Bitrix\Main\Application;
use Bitrix\Main\DB\SqlExpression;
use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Main\Result;
use Bitrix\Main\Type\DateTime;
use Bitrix\Main\UserAccessTable;
use Bitrix\Note\Internal\Configuration;
use Bitrix\Note\Internal\Exceptions\CollectionNotWritableException;
use Bitrix\Note\Internal\Access\Model\CollectionAccessChange;
use Bitrix\Note\Internal\Access\Permission\PermissionDictionary;
use Bitrix\Note\Internal\Access\PortalAdmin;
use Bitrix\Note\Internal\Model\CollectionAccessTable;
use Bitrix\Note\Internal\Model\CollectionTable;
use Bitrix\Note\Internal\Service\Access\AccessRequestCloser;
use Bitrix\Note\Internal\Service\Collaboration\PushNotificationService;
use Bitrix\Note\Internal\Service\Link\DocumentLinkIndexService;
use Bitrix\Note\Internal\Service\PersonalList\PersonalListAudienceResolver;
use Bitrix\Note\Internal\Service\PersonalList\PersonalListsNotifier;
use Bitrix\Note\Internal\Service\Search\SearchCache;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;
use Bitrix\Note\Internal\Service\User\SystemUser;

final class CollectionAccessService
{
	public const LEVEL_NONE = 0;
	public const LEVEL_VIEW = 10;
	public const LEVEL_MANAGE = 30;
	public const LEVEL_MODERATE = 40;
	public const LEVEL_CODE_NONE = 'none';
	public const LEVEL_CODE_VIEW = 'view';
	public const LEVEL_CODE_MANAGE = 'manage';
	public const LEVEL_CODE_MODERATE = 'moderate';
	// What the REST client is told about its own rights over a collection.
	public const ACCESS_CODE_NONE = 'none';
	public const ACCESS_CODE_VIEW = 'view';
	public const ACCESS_CODE_EDIT = 'edit';
	public const ACCESS_CODE_FULL = 'full';

	/**
	 * Ids or codes that go into one IN (...) read. Every access read that takes a list too long for
	 * one statement - users, their access codes, subject codes, documents - is cut into portions of
	 * this size, and one name for it is what says they are the same portion: what a read of a list
	 * costs is a query per portion rather than a query per element.
	 */
	public const QUERY_CHUNK_SIZE = 500;

	/**
	 * Users whose pending relations one walk of an audience may recalculate ({@see CollectionAccessWalk});
	 * a read about a single user neither checks the bound nor spends it. A recalculation is a lock, a
	 * transaction and a rewrite of somebody else's codes (\CAccess::UpdateCodes), and a structure
	 * change marks every employee at once. Whoever does not fit is read as materialised and keeps the
	 * mark for whoever reads them next.
	 */
	public const MAX_PENDING_RECALCULATIONS = 20;

	// Chat codes are the one provider the point path leaves out of a user's codes, and there are
	// plenty of them (\CAccess::GetUserCodes). The batch read leaves out the same ones.
	private const SKIPPED_CODES_PROVIDER = 'imchat';

	// Where the core records that a user's materialised relations are behind their source and have
	// to be recalculated before they are read (\CAccess::NeedToRecalculate).
	private const USER_CODES_CHECK_TABLE = 'b_user_access_check';

	/**
	 * Access codes of one user for the lifetime of the request, keyed by user id.
	 *
	 * The codes describe WHO the user is (their groups, departments, socialnetwork roles), not what
	 * they may do in note: nothing this module writes can change them, and CAccess re-derives them
	 * from the same rows on every call, walking every auth provider (CAccess::UpdateCodes) before it
	 * reaches its own static cache. One document open used to pay that walk three times over - the
	 * caller's own access snapshot, the backlinks counter's snapshot and its source filter.
	 *
	 * @var array<int, array<int, string>>
	 */
	private static array $userAccessCodes = [];
	// Request-scoped level slice keyed by code set. Unlike codes, levels change within a hit,
	// so every ACL writer must call clearUserLevelsCache().
	private static array $userLevelsCache = [];

	/**
	 * The level written in the ACL, and nothing else. The state of the knowledge base is a layer
	 * above this one - ask {@see hasCollectionLevel()} or {@see userHasLevel()} for the decision.
	 */
	public static function getUserLevel(int $collectionId, int $userId, array $accessCodes): int
	{
		return self::getUserAccessSnapshot($collectionId, $userId, $accessCodes)['effective'];
	}

	/**
	 * Single-query lookup that returns both effective level for the user and the '*' policy level.
	 *
	 * @return array{effective: int, policy: int}
	 */
	public static function getUserAccessSnapshot(int $collectionId, int $userId, array $accessCodes): array
	{
		if ($collectionId <= 0 || $userId <= 0)
		{
			return ['effective' => self::LEVEL_NONE, 'policy' => self::LEVEL_NONE];
		}

		$codes = array_values(array_unique(array_filter([
			...$accessCodes,
			'U' . $userId,
			'*',
		], static fn($code) => is_string($code) && $code !== '')));

		// Bounded by the codes the user holds, so the whole answer fits in memory.
		$rows = CollectionAccessTable::query()
			->setSelect(['SUBJECT_CODE', 'LEVEL'])
			->where('COLLECTION_ID', $collectionId)
			->whereIn('SUBJECT_CODE', $codes)
			->fetchAll()
		;

		return self::reduceAccessRows($rows);
	}

	/**
	 * What {@see getUserAccessSnapshot} answers, for many users at once and with no admin shortcut:
	 * one read of the collection ACL plus two reads per chunk of users, whatever the chunk holds -
	 * their access codes and the marks that say whose codes have to be recalculated first
	 * ({@see fetchUserAccessCodes}). The access-request recipient resolver weighs thousands of
	 * moderator candidates on the refusal path, and asking the point method for each of them would
	 * be a query per candidate.
	 *
	 * A valid id nothing grants is not implicitly allowed here: it gets what the ACL says about it,
	 * which is the `'*'` policy or nothing at all.
	 *
	 * @param int[] $userIds
	 * @param CollectionAccessWalk $walk the walk these users are a chunk of: it holds the ACL the
	 *        chunks share and the recalculation budget they spend together. A caller reading one
	 *        chunk and no more may leave it out and get a walk of its own.
	 * @return array<int, array{effective: int, policy: int}> keyed by user id; invalid ids are absent
	 */
	public static function getUsersAccessSnapshots(
		int $collectionId,
		array $userIds,
		CollectionAccessWalk $walk = new CollectionAccessWalk(),
		bool $freshUserAccessCodes = false,
	): array
	{
		$ids = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $userIds),
			static fn(int $id): bool => $id > 0,
		)));
		if ($collectionId <= 0 || $ids === [])
		{
			return [];
		}

		// The whole ACL of the collection rather than the rows these users' codes match: it is the
		// same handful of rows either way, and reading it once per walk keeps the query count off
		// both the users and the chunks they come in.
		$acl = $walk->aclMap($collectionId, static fn(): array => self::fetchAclMap($collectionId));
		$codesByUser = self::fetchUserAccessCodes($ids, $walk, $freshUserAccessCodes);

		$snapshots = [];
		foreach ($ids as $userId)
		{
			$rows = [];
			foreach ($codesByUser[$userId] as $code)
			{
				if (array_key_exists($code, $acl))
				{
					$rows[] = ['SUBJECT_CODE' => $code, 'LEVEL' => $acl[$code]];
				}
			}

			$snapshots[$userId] = self::reduceAccessRows($rows);
		}

		return $snapshots;
	}

	/**
	 * The ACL rules themselves, in one place: a matched explicit `none` closes the collection
	 * outright, otherwise the highest positive explicit row wins, and the `'*'` policy applies only
	 * where the user matched no explicit row at all. Every reader of the ACL folds here, one user or
	 * many, one collection or all of them - a second copy of this fold would drift, and a recipient
	 * list built by the drifted copy would reach people the point check then refuses.
	 *
	 * @param iterable<array{SUBJECT_CODE: string, LEVEL: int|string}> $rows
	 * @return array{effective: int, policy: int}
	 */
	private static function reduceAccessRows(iterable $rows): array
	{
		$policyLevel = self::LEVEL_NONE;
		$personalLevel = null;
		$personalDeny = false;

		foreach ($rows as $row)
		{
			$level = (int)$row['LEVEL'];
			if ((string)$row['SUBJECT_CODE'] === '*')
			{
				$policyLevel = $level;
			}
			elseif ($level === self::LEVEL_NONE)
			{
				$personalDeny = true;
			}
			else
			{
				$personalLevel = max($personalLevel ?? self::LEVEL_NONE, $level);
			}
		}

		$effective = $personalDeny ? self::LEVEL_NONE : ($personalLevel ?? $policyLevel);

		return ['effective' => $effective, 'policy' => $policyLevel];
	}

	/**
	 * The rows of a multi-collection read, split into the per-collection sets {@see reduceAccessRows()}
	 * folds.
	 *
	 * @param iterable<array{COLLECTION_ID: int|string, SUBJECT_CODE: string, LEVEL: int|string}> $rows
	 * @return array<int, list<array{SUBJECT_CODE: string, LEVEL: int}>>
	 */
	private static function groupAccessRowsByCollection(iterable $rows): array
	{
		$grouped = [];
		foreach ($rows as $row)
		{
			$grouped[(int)$row['COLLECTION_ID']][] = [
				'SUBJECT_CODE' => (string)$row['SUBJECT_CODE'],
				'LEVEL' => (int)$row['LEVEL'],
			];
		}

		return $grouped;
	}

	/**
	 * @param list<array{SUBJECT_CODE: string, LEVEL: int}> $rows
	 */
	private static function containsPolicyRow(array $rows): bool
	{
		foreach ($rows as $row)
		{
			if ($row['SUBJECT_CODE'] === '*')
			{
				return true;
			}
		}

		return false;
	}

	/**
	 * Access codes of many users, the same set the point path would answer with for each of them.
	 *
	 * A user the core has marked as behind goes down the point path (\CAccess::getUserCodesArray),
	 * which recalculates before it answers; everybody else is read from b_user_access in chunks.
	 * Reading the table alone for a marked user would answer what was materialised last time, and
	 * the two paths would then disagree about who moderates what. Past
	 * {@see MAX_PENDING_RECALCULATIONS} a marked candidate keeps only the personal code: stale group
	 * relations and the policy they would make applicable are not a confirmed audience.
	 *
	 * `U{id}` and `'*'` are normally added here as the point path adds them: no provider materialises
	 * them. The unconfirmed over-budget branch intentionally keeps only `U{id}`.
	 *
	 * @param int[] $userIds already normalised: positive and unique
	 * @return array<int, list<string>>
	 */
	private static function fetchUserAccessCodes(
		array $userIds,
		CollectionAccessWalk $walk,
		bool $freshUserAccessCodes,
	): array
	{
		$codes = [];
		foreach ($userIds as $userId)
		{
			$codes[$userId] = ['U' . $userId, '*'];
		}

		// Asked about a single user this IS the point path by another name, and the bound - which
		// exists to stop a crowd's worth of foreign recalculation - neither weighs on it nor is spent
		// by it. canGrant() asks exactly that way.
		$isPointLookup = count($userIds) === 1;

		$pending = self::findUsersWithPendingCodes($userIds);
		$materialised = [];
		foreach ($userIds as $userId)
		{
			if ($freshUserAccessCodes && $isPointLookup)
			{
				$codes[$userId] = [...$codes[$userId], ...self::buildUserAccessCodes($userId, true)];
			}
			elseif (isset($pending[$userId]) && self::claimRecalculation($userId, $isPointLookup, $walk))
			{
				$codes[$userId] = [...$codes[$userId], ...self::buildUserAccessCodes($userId)];
			}
			elseif (isset($pending[$userId]))
			{
				$codes[$userId] = ['U' . $userId];
			}
			else
			{
				$materialised[] = $userId;
			}
		}

		foreach (array_chunk($materialised, self::QUERY_CHUNK_SIZE) as $chunk)
		{
			$rows = UserAccessTable::query()
				->setSelect(['USER_ID', 'ACCESS_CODE'])
				->whereIn('USER_ID', $chunk)
				->where('PROVIDER_ID', '!=', self::SKIPPED_CODES_PROVIDER)
				->exec()
			;
			while ($row = $rows->fetch())
			{
				$userId = (int)$row['USER_ID'];
				$code = (string)$row['ACCESS_CODE'];
				if ($code !== '' && isset($codes[$userId]))
				{
					$codes[$userId][] = $code;
				}
			}
		}

		foreach ($codes as $userId => $userCodes)
		{
			$codes[$userId] = array_values(array_unique($userCodes));
		}

		return $codes;
	}

	/**
	 * Whether this user's pending relations may be recalculated here, booking the walk's budget when
	 * they may. Two readers pay nothing: a point lookup, which the bound is not measured against, and
	 * a user this request has already recalculated ({@see $userAccessCodes}).
	 */
	private static function claimRecalculation(int $userId, bool $isPointLookup, CollectionAccessWalk $walk): bool
	{
		if ($isPointLookup || isset(self::$userAccessCodes[$userId]))
		{
			return true;
		}

		return $walk->claimRecalculation();
	}

	/**
	 * Those of the users whose materialised relations the core has marked as behind their source.
	 *
	 * The mark is what \CAccess::NeedToRecalculate reads, per provider; here the providers are not
	 * told apart, so a user marked for any of them is sent down the point path, which recalculates
	 * only what it must. Missing a mark would bring back the disagreement this exists to close.
	 *
	 * @param int[] $userIds already normalised: positive and unique
	 * @return array<int, true>
	 */
	private static function findUsersWithPendingCodes(array $userIds): array
	{
		if ($userIds === [] || !class_exists('\CAccess'))
		{
			return [];
		}

		$connection = Application::getConnection();
		// The moment the core measures the mark against is read in PHP there as well, so a clock the
		// database keeps of its own does not move the boundary between the two paths.
		$now = new DateTime();

		$pending = [];
		foreach (array_chunk($userIds, self::QUERY_CHUNK_SIZE) as $chunk)
		{
			$sql = new SqlExpression(
				'SELECT DISTINCT USER_ID FROM ?# WHERE USER_ID IN (?@) AND DATE_CHECK <= ?',
				self::USER_CODES_CHECK_TABLE,
				$chunk,
				$now,
			);

			$rows = $connection->query($sql->compile());
			while ($row = $rows->fetch())
			{
				$pending[(int)$row['USER_ID']] = true;
			}
		}

		return $pending;
	}

	public static function hasPendingUserAccessCodes(int $userId): bool
	{
		return $userId > 0 && isset(self::findUsersWithPendingCodes([$userId])[$userId]);
	}

	/**
	 * Reads the currently materialised codes without the request or managed caches and without
	 * starting a recalculation. A security decision that already holds its own named lock uses this
	 * only after rejecting a pending recalculation marker.
	 *
	 * @return list<string>
	 */
	public static function readMaterializedUserAccessCodes(int $userId): array
	{
		if ($userId <= 0)
		{
			return [];
		}

		$codes = ['U' . $userId, '*'];
		$rows = UserAccessTable::query()
			->setSelect(['ACCESS_CODE'])
			->where('USER_ID', $userId)
			->where('PROVIDER_ID', '!=', self::SKIPPED_CODES_PROVIDER)
			->exec()
		;
		while ($row = $rows->fetch())
		{
			$code = (string)$row['ACCESS_CODE'];
			if ($code !== '')
			{
				$codes[] = $code;
			}
		}

		return array_values(array_unique($codes));
	}

	/**
	 * Resolves the access snapshot for the current user with admin shortcut.
	 *
	 * Admin gets effective=MODERATE without ACL lookup, but the '*' policy still requires a SELECT
	 * so the UI can render the correct policy label.
	 *
	 * @return array{effective: int, policy: int}
	 */
	public static function getCurrentUserAccessSnapshot(int $collectionId): array
	{
		if ($collectionId <= 0 || TemplatesCollection::isTemplates($collectionId))
		{
			return ['effective' => self::LEVEL_NONE, 'policy' => self::LEVEL_NONE];
		}

		if (PortalAdmin::isCurrentUserAdmin())
		{
			return [
				'effective' => self::LEVEL_MODERATE,
				'policy' => self::getCollectionPolicyLevel($collectionId),
			];
		}

		$userId = (int)CurrentUser::get()->getId();
		if ($userId <= 0)
		{
			return ['effective' => self::LEVEL_NONE, 'policy' => self::LEVEL_NONE];
		}

		$accessCodes = self::getCurrentUserAccessCodes($userId);

		return self::getUserAccessSnapshot($collectionId, $userId, $accessCodes);
	}

	public static function currentUserHasLevel(
		int $collectionId,
		int $requiredLevel,
	): bool
	{
		if ($requiredLevel <= self::LEVEL_NONE)
		{
			return true;
		}

		$userId = (int)CurrentUser::get()->getId();

		if ($userId <= 0 || $collectionId <= 0 || TemplatesCollection::isTemplates($collectionId))
		{
			return false;
		}

		if (PortalAdmin::isCurrentUserAdmin())
		{
			return true;
		}

		$accessCodes = self::getCurrentUserAccessCodes($userId);

		return self::hasCollectionLevel($collectionId, $userId, $accessCodes, $requiredLevel);
	}

	/**
	 * The same question about somebody who is not the current user - the recycle bin and the content
	 * list ask it on behalf of the reader they are drawing for.
	 */
	public static function userHasLevel(
		int $collectionId,
		int $userId,
		int $requiredLevel,
	): bool
	{
		if ($requiredLevel <= self::LEVEL_NONE)
		{
			return true;
		}

		if ($userId <= 0 || $collectionId <= 0 || TemplatesCollection::isTemplates($collectionId))
		{
			return false;
		}

		if (PortalAdmin::isAdmin($userId))
		{
			return true;
		}

		return self::hasCollectionLevel(
			$collectionId,
			$userId,
			self::buildUserAccessCodes($userId),
			$requiredLevel,
		);
	}

	/**
	 * The same decision as {@see userHasLevel()}, asked about many knowledge bases at once. A page of
	 * sections asks it about every base it draws, and one base at a time cost a query for its ACL
	 * rows each. Here they go as one query for the whole page.
	 *
	 * @param int[] $collectionIds
	 * @return array<int, bool> keyed by base, in the order asked
	 */
	public static function batchHasLevel(
		array $collectionIds,
		int $userId,
		int $requiredLevel,
	): array
	{
		$ids = array_values(array_unique(array_filter(
			array_map(static fn($id): int => (int)$id, $collectionIds),
			static fn(int $id): bool => $id > 0 && !TemplatesCollection::isTemplates($id),
		)));
		if (empty($ids))
		{
			return [];
		}

		if ($requiredLevel <= self::LEVEL_NONE)
		{
			return array_fill_keys($ids, true);
		}

		if ($userId <= 0)
		{
			return array_fill_keys($ids, false);
		}

		$allowed = array_fill_keys($ids, true);
		$open = $ids;

		if (PortalAdmin::isAdmin($userId))
		{
			return $allowed;
		}

		// '*' is the policy row of a base and is not among a user's own codes, while the single-base
		// path adds it itself - without it a base open to everyone would read as closed here.
		$codes = array_values(array_unique([...self::buildUserAccessCodes($userId), 'U' . $userId, '*']));
		$levels = self::batchGetUserLevels($open, $codes);
		foreach ($open as $id)
		{
			$allowed[$id] = (int)($levels[$id] ?? self::LEVEL_NONE) >= $requiredLevel;
		}

		return $allowed;
	}

	/**
	 * Whether the knowledge base accepts writes at all. This is a question about the base and
	 * not about the person: an archived base is read-only for everybody, its administrator included.
	 *
	 * The check is separate from the level on purpose - the level answers "may this user", the state
	 * answers "may anyone", and creation, moving into the base and import all need the second one.
	 * Hiding the button is not enough: a new document is created live, so a creation that slipped
	 * through would leave an archived base archived by flag only.
	 */
	public static function collectionAcceptsWrites(int $collectionId): bool
	{
		return DocumentAccessService::collectionStateAllowed($collectionId, []);
	}

	/**
	 * @throws CollectionNotWritableException
	 */
	public static function assertCollectionAcceptsWrites(int $collectionId): void
	{
		if (!self::collectionAcceptsWrites($collectionId))
		{
			throw new CollectionNotWritableException($collectionId);
		}
	}

	public static function hasCollectionLevel(
		int $collectionId,
		int $userId,
		array $accessCodes,
		int $requiredLevel,
	): bool
	{
		if ($requiredLevel <= self::LEVEL_NONE)
		{
			return true;
		}

		return self::getUserLevel($collectionId, $userId, $accessCodes) >= $requiredLevel;
	}

	public static function normalizePolicyLevel(string|int|null $level): int
	{
		if (is_int($level))
		{
			return match ($level)
			{
				self::LEVEL_VIEW => self::LEVEL_VIEW,
				self::LEVEL_MANAGE => self::LEVEL_MANAGE,
				self::LEVEL_MODERATE => self::LEVEL_MODERATE,
				default => self::LEVEL_NONE,
			};
		}
		if (is_string($level) && is_numeric($level))
		{
			return self::normalizePolicyLevel((int)$level);
		}

		$normalized = mb_strtolower(trim((string)$level));

		return match ($normalized)
		{
			self::LEVEL_CODE_VIEW => self::LEVEL_VIEW,
			self::LEVEL_CODE_MANAGE => self::LEVEL_MANAGE,
			self::LEVEL_CODE_MODERATE => self::LEVEL_MODERATE,
			default => self::LEVEL_NONE,
		};
	}

	public static function normalizePermissionLevel(string|int|null $level): int
	{
		if (is_int($level))
		{
			return match ($level)
			{
				self::LEVEL_VIEW => self::LEVEL_VIEW,
				self::LEVEL_MANAGE => self::LEVEL_MANAGE,
				self::LEVEL_MODERATE => self::LEVEL_MODERATE,
				default => self::LEVEL_NONE,
			};
		}
		if (is_string($level) && is_numeric($level))
		{
			return self::normalizePermissionLevel((int)$level);
		}

		$normalized = mb_strtolower(trim((string)$level));

		return match ($normalized)
		{
			self::LEVEL_CODE_VIEW => self::LEVEL_VIEW,
			self::LEVEL_CODE_MANAGE => self::LEVEL_MANAGE,
			self::LEVEL_CODE_MODERATE => self::LEVEL_MODERATE,
			default => self::LEVEL_NONE,
		};
	}

	public static function levelToCode(int $level): string
	{
		return match ($level)
		{
			self::LEVEL_VIEW => self::LEVEL_CODE_VIEW,
			self::LEVEL_MANAGE => self::LEVEL_CODE_MANAGE,
			self::LEVEL_MODERATE => self::LEVEL_CODE_MODERATE,
			default => self::LEVEL_CODE_NONE,
		};
	}

	public static function getCollectionPolicyLevel(int $collectionId): int
	{
		if ($collectionId <= 0)
		{
			return self::LEVEL_NONE;
		}

		$row = CollectionAccessTable::query()
			->setSelect(['LEVEL'])
			->where('COLLECTION_ID', $collectionId)
			->where('SUBJECT_CODE', '*')
			->fetch()
		;

		return $row ? self::normalizePolicyLevel((int)$row['LEVEL']) : self::LEVEL_NONE;
	}

	/**
	 * The `'*'` level of many collections at once - one query for a whole page of a list.
	 *
	 * @param int[] $collectionIds
	 * @return array<int, int> level keyed by collection id; a collection without a `'*'` row is absent
	 */
	public static function batchGetPolicyLevels(array $collectionIds): array
	{
		$ids = array_values(array_unique(array_filter(array_map('intval', $collectionIds))));
		if (empty($ids))
		{
			return [];
		}

		$query = CollectionAccessTable::query()
			->setSelect(['COLLECTION_ID', 'LEVEL'])
			->whereIn('COLLECTION_ID', $ids)
			->where('SUBJECT_CODE', '*')
			->exec()
		;

		$levels = [];
		while ($row = $query->fetch())
		{
			$levels[(int)$row['COLLECTION_ID']] = self::normalizePolicyLevel((int)$row['LEVEL']);
		}

		return $levels;
	}

	/**
	 * The level as the REST client is told it: what the caller may do, not which internal rank they hold.
	 */
	public static function levelToAccessCode(int $level): string
	{
		return match (true)
		{
			$level >= self::LEVEL_MODERATE => self::ACCESS_CODE_FULL,
			$level >= self::LEVEL_MANAGE => self::ACCESS_CODE_EDIT,
			$level >= self::LEVEL_VIEW => self::ACCESS_CODE_VIEW,
			default => self::ACCESS_CODE_NONE,
		};
	}

	/**
	 * Idempotently grants the supplied access level to a single subject (`U{userId}` or
	 * a group/role code) on a collection. If a row already exists for the (collection,
	 * subject) pair, its LEVEL is updated; otherwise a new row is inserted.
	 *
	 * Used by the landing import (SDD P3.T1) to guarantee the initiator keeps
	 * LEVEL_MODERATE on a freshly created collection regardless of whether the
	 * default-access bootstrap already ran.
	 */
	public static function grantUserLevel(int $collectionId, int $userId, int $level, ?int $actorId = null): Result
	{
		$result = new Result();
		if ($collectionId <= 0 || $userId <= 0)
		{
			$result->addError(new \Bitrix\Main\Error('Invalid collection or user id'));

			return $result;
		}

		$normalizedLevel = self::normalizePermissionLevel($level);
		$subjectCode = 'U' . $userId;
		$actor = $actorId ?? $userId;

		$existing = CollectionAccessTable::query()
			->setSelect(['ID', 'LEVEL'])
			->where('COLLECTION_ID', $collectionId)
			->where('SUBJECT_CODE', $subjectCode)
			->fetch()
		;

		if ($existing)
		{
			if ((int)$existing['LEVEL'] === $normalizedLevel)
			{
				PermissionDictionary::clearCollectionPermissionsCache();

				return $result;
			}

			$update = CollectionAccessTable::update((int)$existing['ID'], [
				'LEVEL' => $normalizedLevel,
			]);
			if (!$update->isSuccess())
			{
				$result->addErrors($update->getErrors());
			}
		}
		else
		{
			$add = CollectionAccessTable::add([
				'COLLECTION_ID' => $collectionId,
				'SUBJECT_CODE' => $subjectCode,
				'LEVEL' => $normalizedLevel,
				'CREATED_BY' => $actor,
			]);
			if (!$add->isSuccess())
			{
				$result->addErrors($add->getErrors());
			}
		}

		PermissionDictionary::clearCollectionPermissionsCache();
		self::clearUserLevelsCache();
		SearchCache::invalidateWindows();

		return $result;
	}

	/**
	 * Creates the default ACL rows for a freshly created collection:
	 *  - owner (`U{userId}`) gets LEVEL_MODERATE
	 *  - everyone else (`*`) gets LEVEL_NONE
	 */
	public static function createDefaultAccess(int $collectionId, int $userId): void
	{
		if ($collectionId <= 0 || $userId <= 0)
		{
			return;
		}

		CollectionAccessTable::add([
			'COLLECTION_ID' => $collectionId,
			'SUBJECT_CODE' => 'U' . $userId,
			'LEVEL' => self::LEVEL_MODERATE,
			'CREATED_BY' => $userId,
		]);

		CollectionAccessTable::add([
			'COLLECTION_ID' => $collectionId,
			'SUBJECT_CODE' => '*',
			'LEVEL' => self::LEVEL_NONE,
			'CREATED_BY' => $userId,
		]);

		self::clearUserLevelsCache();
		SearchCache::invalidateWindows();
	}

	/**
	 * System-only ACL row writer for the '*' subject. Idempotent.
	 * CREATED_BY is set to SystemUser::ID. Use only for module bootstrap
	 * (welcome content). Do NOT call from user-facing code — use
	 * replaceCollectionPermissions() instead.
	 */
	public static function installSystemPolicy(int $collectionId, int $policyLevel): Result
	{
		$result = new Result();
		if ($collectionId <= 0)
		{
			$result->addError(new \Bitrix\Main\Error('Invalid collection id for system policy.'));

			return $result;
		}

		$normalizedLevel = self::normalizePolicyLevel($policyLevel);

		$existing = CollectionAccessTable::query()
			->setSelect(['ID', 'LEVEL'])
			->where('COLLECTION_ID', $collectionId)
			->where('SUBJECT_CODE', '*')
			->fetch()
		;

		if ($existing)
		{
			if ((int)$existing['LEVEL'] === $normalizedLevel)
			{
				PermissionDictionary::clearCollectionPermissionsCache();

				return $result;
			}

			$updateResult = CollectionAccessTable::update((int)$existing['ID'], [
				'LEVEL' => $normalizedLevel,
			]);
			if (!$updateResult->isSuccess())
			{
				$result->addErrors($updateResult->getErrors());
			}
		}
		else
		{
			$addResult = CollectionAccessTable::add([
				'COLLECTION_ID' => $collectionId,
				'SUBJECT_CODE' => '*',
				'LEVEL' => $normalizedLevel,
				'CREATED_BY' => SystemUser::ID,
			]);
			if (!$addResult->isSuccess())
			{
				$result->addErrors($addResult->getErrors());
			}
		}

		PermissionDictionary::clearCollectionPermissionsCache();
		self::clearUserLevelsCache();
		SearchCache::invalidateWindows();

		return $result;
	}

	public static function replaceCollectionPermissions(
		int $collectionId,
		array $permissions,
		int $actorId,
		string|int $policyLevel = self::LEVEL_NONE,
		?PushNotificationService $pushService = null,
		?DocumentLinkIndexService $linkIndexService = null,
	): Result
	{
		$result = new Result();
		if ($collectionId <= 0)
		{
			$result->addError(new \Bitrix\Main\Error('Invalid collection id'));

			return $result;
		}

		$normalizedPolicyLevel = self::normalizePolicyLevel($policyLevel);

		// Snapshot the existing ACL outside the transaction so the diff can fire after commit.
		$oldRows = self::fetchAclMap($collectionId);

		$prepared = [];
		$prepared['*'] = [
			'COLLECTION_ID' => $collectionId,
			'SUBJECT_CODE' => '*',
			'LEVEL' => $normalizedPolicyLevel,
			'CREATED_BY' => $actorId,
		];

		foreach ($permissions as $permission)
		{
			$subjectCode = (string)($permission['subjectCode'] ?? '');
			$level = self::normalizePermissionLevel($permission['level'] ?? self::LEVEL_NONE);

			if (!AccessCode::isValid($subjectCode))
			{
				continue;
			}

			if (!in_array($level, [self::LEVEL_NONE, self::LEVEL_VIEW, self::LEVEL_MANAGE, self::LEVEL_MODERATE], true))
			{
				continue;
			}

			$prepared[$subjectCode] = [
				'COLLECTION_ID' => $collectionId,
				'SUBJECT_CODE' => $subjectCode,
				'LEVEL' => $level,
				'CREATED_BY' => $actorId,
			];
		}

		$hasModerator = false;
		foreach ($prepared as $row)
		{
			if ((int)$row['LEVEL'] === self::LEVEL_MODERATE)
			{
				$hasModerator = true;
				break;
			}
		}
		if (!$hasModerator)
		{
			$result->addError(new \Bitrix\Main\Error(
				'Collection must have at least one moderator',
				'NOTE_COLLECTION_NO_MODERATOR'
			));

			return $result;
		}

		$connection = Application::getConnection();
		$connection->startTransaction();
		$committed = false;
		try
		{
			$updateCollectionResult = CollectionTable::update($collectionId, [
				'UPDATED_BY' => $actorId,
			]);
			if (!$updateCollectionResult->isSuccess())
			{
				$result->addErrors($updateCollectionResult->getErrors());
				$connection->rollbackTransaction();

				return $result;
			}

			$deleteResult = self::deleteCollectionPermissions($collectionId);
			if (!$deleteResult->isSuccess())
			{
				$result->addErrors($deleteResult->getErrors());
				$connection->rollbackTransaction();

				return $result;
			}

			if (!empty($prepared))
			{
				$sqlHelper = $connection->getSqlHelper();
				$values = [];
				foreach ($prepared as $row)
				{
					$values[] = sprintf(
						"(%s, %d, '%s', %d, %d)",
						$sqlHelper->convertToDbDateTime(new \Bitrix\Main\Type\DateTime()),
						$collectionId,
						$sqlHelper->forSql((string)$row['SUBJECT_CODE']),
						(int)$row['LEVEL'],
						(int)$row['CREATED_BY'],
					);
				}

				$connection->queryExecute(
					'INSERT INTO b_note_collection_access'
					. ' (CREATED_AT, COLLECTION_ID, SUBJECT_CODE, LEVEL, CREATED_BY) VALUES '
					. implode(', ', $values)
				);
			}

			$connection->commitTransaction();
			$committed = true;
		}
		catch (\Throwable $e)
		{
			$connection->rollbackTransaction();
			$result->addError(new \Bitrix\Main\Error($e->getMessage()));
		}

		PermissionDictionary::clearCollectionPermissionsCache();
		self::clearUserLevelsCache();
		SearchCache::invalidateWindows();

		if ($committed && $oldRows !== [])
		{
			// Initial ACL bootstrap (oldRows empty) is covered by collectionCreate emission;
			// no one is subscribed to NOTE_COLLECTION_{id}_ACL yet anyway.
			$newRows = self::projectAclMap($prepared);
			$change = CollectionAccessChange::lexical($oldRows, $newRows);
			$grantedSubjectCodes = [];
			foreach ($newRows as $subjectCode => $newLevel)
			{
				if (
					$subjectCode !== '*'
					&& $newLevel >= self::LEVEL_VIEW
					&& ($oldRows[$subjectCode] ?? self::LEVEL_NONE) < self::LEVEL_VIEW
				)
				{
					$grantedSubjectCodes[] = $subjectCode;
				}
			}
			$policyOpenedView = ($oldRows['*'] ?? self::LEVEL_NONE) < self::LEVEL_VIEW
				&& ($newRows['*'] ?? self::LEVEL_NONE) >= self::LEVEL_VIEW
			;
			if ($change->maybeBoundary())
			{
				try
				{
					($linkIndexService ?? new DocumentLinkIndexService())->notifyMentionTargetCollectionChanged($collectionId);
				}
				catch (\Throwable)
				{
				}
			}
			self::dispatchAccessChange($collectionId, $change, $pushService);
			if ($grantedSubjectCodes !== [] || $policyOpenedView)
			{
				// Never throws: it runs after the commit and outside the try/catch above, so a
				// refusal of its own must not be reported as a failed permission save.
				(new AccessRequestCloser())->closeGrantedOnCollection(
					$collectionId,
					$grantedSubjectCodes,
					$policyOpenedView,
				);
			}
		}

		return $result;
	}

	/**
	 * @return array<string, int> SUBJECT_CODE => LEVEL
	 */
	private static function fetchAclMap(int $collectionId): array
	{
		$query = CollectionAccessTable::query()
			->setSelect(['SUBJECT_CODE', 'LEVEL'])
			->where('COLLECTION_ID', $collectionId)
			->exec()
		;

		$map = [];
		while ($row = $query->fetch())
		{
			$code = (string)$row['SUBJECT_CODE'];
			if ($code !== '')
			{
				$map[$code] = (int)$row['LEVEL'];
			}
		}

		return $map;
	}

	/**
	 * @param array<string, array{LEVEL: int, SUBJECT_CODE: string, ...}> $prepared
	 * @return array<string, int>
	 */
	private static function projectAclMap(array $prepared): array
	{
		$map = [];
		foreach ($prepared as $code => $row)
		{
			$code = (string)$code;
			if ($code !== '')
			{
				$map[$code] = (int)$row['LEVEL'];
			}
		}

		return $map;
	}

	private static function dispatchAccessChange(int $collectionId, CollectionAccessChange $change, ?PushNotificationService $pushService): void
	{
		if (!Configuration::isAccessCascadeBroadcastEnabled())
		{
			return;
		}

		$push = $pushService ?? new PushNotificationService();
		$maybeBoundary = $change->maybeBoundary();
		$push->dispatchAfterCommit(static function () use ($push, $collectionId, $maybeBoundary): void {
			$push->sendToCollectionAcl($collectionId, 'collectionCapabilities', [
				'collectionId' => $collectionId,
			]);
			if ($maybeBoundary)
			{
				$ownersNotified = (new PersonalListsNotifier($push))->notifyOwnersOnce(
					'collectionAccessChange',
					static fn(): array => (new PersonalListAudienceResolver())->forCollection($collectionId),
					$collectionId,
				);
				$push->sendGlobal(
					'collectionListInvalidated',
					['collectionId' => $collectionId] + ($ownersNotified ? ['ownersNotified' => true] : []),
				);
			}
		});
	}

	public static function getCollectionPermissions(int $collectionId): array
	{
		if ($collectionId <= 0)
		{
			return [];
		}

		$accessItems = CollectionAccessTable::getList([
			'select' => ['SUBJECT_CODE', 'LEVEL'],
			'filter' => [
				'=COLLECTION_ID' => $collectionId,
				'!=SUBJECT_CODE' => '*',
			],
			'order' => ['SUBJECT_CODE' => 'ASC'],
		])->fetchCollection();

		return array_map(static fn($item): array => [
			'subjectCode' => (string)$item->getSubjectCode(),
			'level' => self::levelToCode((int)$item->getLevel()),
		], $accessItems->getAll());
	}

	/**
	 * The other direction of {@see buildUserAccessCodes()}: subject codes split into the people they
	 * name outright and the codes whose members have to be looked up in b_user_access. Every reader
	 * that turns an ACL into people starts here, and what each of them then does with its own bound
	 * is its own business - one walks a cap ascending, another stops the query at what is left of it.
	 *
	 * `'*'` names nobody and is dropped: the policy row weighs on everyone's level, it is not an
	 * audience of its own.
	 *
	 * @param string[] $subjectCodes
	 * @return array{userIds: int[], lookupCodes: string[]} both unique, in the order they came in
	 */
	public static function splitSubjectCodes(array $subjectCodes): array
	{
		$userIds = [];
		$lookupCodes = [];

		foreach ($subjectCodes as $subjectCode)
		{
			$code = is_string($subjectCode) ? $subjectCode : '';
			if ($code === '' || $code === '*')
			{
				continue;
			}

			if (preg_match('/^U(\d+)$/', $code, $matches) === 1)
			{
				$userId = (int)$matches[1];
				if ($userId > 0)
				{
					$userIds[$userId] = true;
				}
			}
			else
			{
				$lookupCodes[$code] = true;
			}
		}

		return ['userIds' => array_keys($userIds), 'lookupCodes' => array_keys($lookupCodes)];
	}

	public static function buildUserAccessCodes(int $userId, bool $fresh = false): array
	{
		if ($userId <= 0 || !class_exists('\CAccess'))
		{
			return [];
		}
		if ($fresh)
		{
			unset(self::$userAccessCodes[$userId]);
			\CAccess::ClearCache($userId);
		}

		if (isset(self::$userAccessCodes[$userId]))
		{
			return self::$userAccessCodes[$userId];
		}

		$codes = \CAccess::getUserCodesArray($userId);
		$codes = is_array($codes) ? $codes : [];
		$codes[] = 'U' . $userId;

		self::$userAccessCodes[$userId] = array_values(array_unique(array_filter(
			$codes,
			static fn($code) => is_string($code) && $code !== '',
		)));

		return self::$userAccessCodes[$userId];
	}

	/**
	 * Drops the request-lifetime code cache. Production has nothing to call this - the codes cannot
	 * change under a running request - but a test that swaps the current user or grants a group
	 * membership mid-run has to, exactly as it already clears UserAccessItem's own cache.
	 *
	 * The recalculation budget does not live here any more: it belongs to the walk that spends it
	 * ({@see CollectionAccessWalk}), so it ends with that walk and there is nothing to reset.
	 */
	public static function clearUserAccessCodesCache(): void
	{
		self::$userAccessCodes = [];
	}

	public static function batchGetUserLevels(array $collectionIds, array $accessCodes): array
	{
		if (empty($collectionIds) || empty($accessCodes))
		{
			return [];
		}

		$rowsByCollection = self::groupAccessRowsByCollection(
			CollectionAccessTable::query()
				->setSelect(['COLLECTION_ID', 'SUBJECT_CODE', 'LEVEL'])
				->whereIn('COLLECTION_ID', $collectionIds)
				->whereIn('SUBJECT_CODE', $accessCodes)
				->fetchAll()
		);

		$result = [];
		foreach ($collectionIds as $collectionId)
		{
			$collectionId = (int)$collectionId;
			if (isset($rowsByCollection[$collectionId]))
			{
				$result[$collectionId] = self::reduceAccessRows($rowsByCollection[$collectionId])['effective'];
			}
		}

		return $result;
	}

	/**
	 * Levels of every knowledge base the user touches. The archived state stays in the map -
	 * archiving materialises itself on every document of the base, and the archive surfaces read
	 * this very map.
	 */
	public static function getAllUserLevels(array $accessCodes): array
	{
		if (empty($accessCodes))
		{
			return ['effective' => [], 'policy' => []];
		}

		$codes = array_values(array_unique(array_merge($accessCodes, ['*'])));

		$cacheKey = self::userLevelsCacheKey($codes);
		if (isset(self::$userLevelsCache[$cacheKey]))
		{
			return self::$userLevelsCache[$cacheKey];
		}

		// Read as a stream, and ordered so that the rows of one collection arrive together: this is
		// the ACL of every base the person touches, and it is asked for by the sidebar
		// ({@see \Bitrix\Note\Internal\Service\Sidebar\AccessibleTreeService}), the base list and
		// search. Materialising the whole answer - once as rows, once as their grouping - is what the
		// order buys its way out of: only the rows of the collection being folded are ever in memory.
		$query = CollectionAccessTable::query()
			->setSelect(['COLLECTION_ID', 'SUBJECT_CODE', 'LEVEL'])
			->whereIn('SUBJECT_CODE', $codes)
			->addOrder('COLLECTION_ID')
			->exec()
		;

		$effective = [];
		$policy = [];
		$currentId = 0;
		$currentRows = [];
		while ($row = $query->fetch())
		{
			$collectionId = (int)$row['COLLECTION_ID'];
			if ($collectionId !== $currentId)
			{
				self::foldCollectionRows($currentId, $currentRows, $effective, $policy);
				$currentId = $collectionId;
				$currentRows = [];
			}

			$currentRows[] = [
				'SUBJECT_CODE' => (string)$row['SUBJECT_CODE'],
				'LEVEL' => (int)$row['LEVEL'],
			];
		}
		self::foldCollectionRows($currentId, $currentRows, $effective, $policy);

		$slice = ['effective' => $effective, 'policy' => $policy];
		self::$userLevelsCache[$cacheKey] = $slice;

		return $slice;
	}

	/**
	 * Order-independent key, so the same code set assembled differently hits the same entry.
	 *
	 * @param string[] $codes
	 */
	private static function userLevelsCacheKey(array $codes): string
	{
		sort($codes);

		return implode('|', $codes);
	}

	/**
	 * Drops the memoised level slice; every writer of b_note_collection_access must call it.
	 */
	public static function clearUserLevelsCache(): void
	{
		self::$userLevelsCache = [];
	}

	/**
	 * Folds one collection's slice of a streamed ACL read into the two maps
	 * {@see getAllUserLevels()} answers with.
	 *
	 * @param list<array{SUBJECT_CODE: string, LEVEL: int}> $rows
	 * @param array<int, int> $effective
	 * @param array<int, int> $policy
	 */
	private static function foldCollectionRows(
		int $collectionId,
		array $rows,
		array &$effective,
		array &$policy,
	): void
	{
		if ($collectionId <= 0 || $rows === [])
		{
			return;
		}

		$snapshot = self::reduceAccessRows($rows);
		$effective[$collectionId] = $snapshot['effective'];

		// A collection with no '*' row of its own keeps no key here: that is how the caller tells
		// it from a policy of `none` and falls back on the level stored with the collection.
		if (self::containsPolicyRow($rows))
		{
			$policy[$collectionId] = $snapshot['policy'];
		}
	}

	public static function userHasManageableCollection(int $userId): bool
	{
		if ($userId <= 0)
		{
			return false;
		}

		if (PortalAdmin::isAdmin($userId))
		{
			$row = CollectionTable::query()
				->setSelect(['ID'])
				->where('IS_ARCHIVED', 'N')
				->whereNull('TRASHED_AT')
				->where('ID', '!=', TemplatesCollection::id())
				->setLimit(1)
				->exec()
				->fetch()
			;

			return !empty($row);
		}

		$accessCodes = self::buildUserAccessCodes($userId);
		if (empty($accessCodes))
		{
			return false;
		}

		$manageableIds = [];
		$levels = self::getAllUserLevels($accessCodes);
		foreach ($levels['effective'] ?? [] as $collectionId => $level)
		{
			if ((int)$level >= self::LEVEL_MANAGE)
			{
				$manageableIds[] = (int)$collectionId;
			}
		}

		if (empty($manageableIds))
		{
			return false;
		}

		// The level survives deletion, the base does not: a user whose only base is in the bin has
		// nothing to manage.
		$row = CollectionTable::query()
			->setSelect(['ID'])
			->whereIn('ID', $manageableIds)
			->whereNull('TRASHED_AT')
			->setLimit(1)
			->exec()
			->fetch()
		;

		return !empty($row);
	}

	private static function getCurrentUserAccessCodes(int $userId): array
	{
		if ($userId <= 0 || !class_exists('\CAccess'))
		{
			return [];
		}

		$codes = \CAccess::getUserCodesArray($userId);

		return is_array($codes) ? $codes : [];
	}

	private static function deleteCollectionPermissions(int $collectionId): Result
	{
		$result = new Result();

		CollectionAccessTable::deleteByFilter(['=COLLECTION_ID' => $collectionId]);
		self::clearUserLevelsCache();
		SearchCache::invalidateWindows();

		return $result;
	}
}
