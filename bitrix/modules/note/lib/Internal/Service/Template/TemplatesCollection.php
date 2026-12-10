<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\Template;

use Bitrix\Main\Application;
use Bitrix\Main\Config\Option;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\SiteTable;
use Bitrix\Main\SystemException;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Exceptions\CollectionNotFoundException;
use Bitrix\Note\Internal\Model\CollectionTable;
use Bitrix\Note\Internal\Repository\CollectionRepository;
use Bitrix\Note\Internal\Service\Config\FreshOption;
use Bitrix\Note\Internal\Service\User\SystemUser;

/**
 * The hidden system knowledge base that holds every article template: a template is a document whose
 * COLLECTION_ID is this base. Its id lives in a module option, so telling a template apart costs no query.
 *
 * The base has no access rows and no description document: nobody holds a level on it, and every place
 * that works with bases refuses it by id.
 */
final class TemplatesCollection
{
	public const OPTION = 'templates_collection_id';
	public const LOCK = 'note_templates_collection';
	public const LOCK_TIMEOUT = 10;

	private const MODULE_ID = 'note';
	private const FALLBACK_NAME = 'Templates';

	private static ?int $id = null;

	public function __construct(
		private readonly CollectionRepository $collectionRepository = new CollectionRepository(),
	)
	{
	}

	/**
	 * Id of the system base, 0 while it has not been created yet.
	 */
	public static function id(): int
	{
		if (self::$id === null)
		{
			self::$id = max(0, (int)Option::get(self::MODULE_ID, self::OPTION, 0));
		}

		return self::$id;
	}

	public static function isTemplates(int $collectionId): bool
	{
		return $collectionId > 0 && $collectionId === self::id();
	}

	/**
	 * Refuses the system base the way a missing one is refused: commands over bases must not reach it.
	 *
	 * @throws CollectionNotFoundException
	 */
	public static function assertNotTemplates(int $collectionId): void
	{
		if (self::isTemplates($collectionId))
		{
			throw new CollectionNotFoundException();
		}
	}

	public static function resetCache(): void
	{
		self::$id = null;
	}

	/**
	 * Id of the system base, created first when there is none (or the stored one is gone).
	 *
	 * Takes a named lock of its own: on MySQL 5.6 a session holds one at a time, so call it before taking
	 * any other, never inside one.
	 *
	 * @throws SystemException when the lock could not be taken or the base could not be created
	 */
	public function ensure(): int
	{
		$id = self::id();
		if ($id > 0 && $this->collectionRepository->exists($id))
		{
			return $id;
		}

		$connection = Application::getConnection();
		if (!$connection->lock(self::LOCK, self::LOCK_TIMEOUT))
		{
			throw new SystemException('Could not acquire the templates collection lock');
		}

		try
		{
			// Another process may have created it while this one waited: the option cache of this process
			// does not know that yet.
			$stored = $this->readStoredId();
			if ($stored > 0 && $this->collectionRepository->exists($stored))
			{
				self::$id = $stored;

				return $stored;
			}

			// The row and the option that names it go together: a base left without the option would never
			// be recognized, and the next run would make another one.
			$connection->startTransaction();
			try
			{
				$id = $this->create();
				Option::set(self::MODULE_ID, self::OPTION, (string)$id);
				$connection->commitTransaction();
			}
			catch (\Throwable $e)
			{
				$connection->rollbackTransaction();
				self::$id = null;

				throw $e;
			}
			self::$id = $id;

			return $id;
		}
		finally
		{
			$connection->unlock(self::LOCK);
		}
	}

	private function create(): int
	{
		$now = new DateTime();
		$result = CollectionTable::add([
			'NAME' => $this->name(),
			'CREATED_BY' => SystemUser::ID,
			'UPDATED_BY' => SystemUser::ID,
			'CREATED_AT' => $now,
			'UPDATED_AT' => $now,
			'POSITION' => 0,
			'POLICY_LEVEL' => 0,
		]);
		if (!$result->isSuccess())
		{
			throw new SystemException(
				'Failed to create the templates collection: ' . implode(', ', $result->getErrorMessages())
			);
		}

		return (int)$result->getId();
	}

	/**
	 * The value of the option as the database holds it now, past the option cache of this process.
	 */
	private function readStoredId(): int
	{
		return max(0, (int)FreshOption::read(self::MODULE_ID, self::OPTION, '0'));
	}

	/**
	 * Nobody sees the name; it is in the language of the portal so that the row reads sensibly in the
	 * database.
	 */
	private function name(): string
	{
		$site = SiteTable::getList([
			'select' => ['LANGUAGE_ID'],
			'filter' => ['=DEF' => 'Y'],
			'limit' => 1,
		])->fetch();
		$language = $site === false ? null : ((string)$site['LANGUAGE_ID'] ?: null);

		$name = trim((string)Loc::getMessage('NOTE_TEMPLATES_COLLECTION_NAME', null, $language));

		return $name !== '' ? $name : self::FALLBACK_NAME;
	}
}
