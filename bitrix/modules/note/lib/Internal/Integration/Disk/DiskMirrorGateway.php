<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Integration\Disk;

use Bitrix\Disk\AttachedObject;
use Bitrix\Disk\Configuration as DiskConfiguration;
use Bitrix\Disk\Driver;
use Bitrix\Disk\File;
use Bitrix\Disk\Folder;
use Bitrix\Disk\Storage;
use Bitrix\Disk\SystemUser;
use Bitrix\Disk\Ui\Text;
use Bitrix\Main\Diag\LoggerFactory;
use Bitrix\Main\Loader;
use Bitrix\Main\Security\Sign\HmacAlgorithm;
use Bitrix\Main\Security\Sign\Signer;
use Bitrix\Note\Internal\Integration\Disk\Mirror\MirrorAddOutcome;
use Bitrix\Note\Internal\Integration\Disk\Mirror\MirrorDeleteOutcome;
use Bitrix\Note\Internal\Integration\Disk\Mirror\NoteMirrorProxyType;
use Psr\Log\LoggerInterface;
use Psr\Log\NullLogger;

/**
 * The steps of Disk a hidden mirror of a note file is made of, each on its own: the mirror is a Disk object of
 * the system storage of note built on a clone of the note file, attached to the document read-only, so
 * that Disk can show its HTML in its sandbox. Which steps to take and in what order is not decided here.
 *
 * The link between a file and its mirror is kept by Disk: the object of the storage of note with the same
 * UNIQUE_CODE, and its attachment to the document. A step that fails logs a warning and reports the failure; nothing
 * is thrown. The clone keeps the physical bytes shared with the file of note.
 *
 * Not final: a failing Disk cannot be produced on demand, so tests replace the steps.
 */
class DiskMirrorGateway
{
	public const STORAGE_ENTITY_ID = 'note_mirror';
	private const MODULE_ID = 'note';
	public const LOGGER_ID = 'note.disk_mirror';
	private const MAX_NAME_LENGTH = 255;
	private const CODE_PREFIX = 'nm';
	private const CODE_SALT = 'note.disk_mirror.code';

	private static ?int $storageId = null;

	private ?LoggerInterface $logger;

	public function __construct(
		private readonly DiskGateway $diskGateway = new DiskGateway(),
		?LoggerInterface $logger = null,
	)
	{
		$this->logger = $logger;
	}

	public function isAvailable(): bool
	{
		return Loader::includeModule('disk');
	}

	public function showHtmlUrl(int $attachedObjectId): string
	{
		return Driver::getInstance()->getUrlManager()->getUrlForShowHtmlAttached($attachedObjectId);
	}

	/**
	 * The largest HTML file Disk will show in its viewer; 0 without Disk.
	 */
	public function maxHtmlSize(): int
	{
		return $this->isAvailable() ? DiskConfiguration::getMaxSizeForHtmlViewer() : 0;
	}

	/**
	 * The storage of note mirrors, never created here: no storage means no mirrors. Once found it is remembered
	 * for the hit; its absence is not, since a long process (an agent, a CLI run) may see another request create it.
	 */
	public function findStorageId(): ?int
	{
		if (self::$storageId !== null)
		{
			return self::$storageId;
		}

		if (!$this->isAvailable())
		{
			return null;
		}

		$row = Storage::getList([
			'select' => ['ID'],
			'filter' => [
				'=MODULE_ID' => self::MODULE_ID,
				'=ENTITY_TYPE' => NoteMirrorProxyType::class,
				'=ENTITY_ID' => self::STORAGE_ENTITY_ID,
			],
			'limit' => 1,
		])->fetch();

		self::$storageId = $row ? (int)$row['ID'] : null;

		return self::$storageId;
	}

	public static function resetStorageCache(): void
	{
		self::$storageId = null;
	}

	/**
	 * The unique code of the mirror of the file: the barrier against a second mirror of the same file. Twenty
	 * characters of the alphabet Disk generates its own codes from, which is what its model validates.
	 *
	 * The code opens the unified link of Disk, which tells the name and the size of the file to any employee, so
	 * it must not be guessed from the id of the file: it is a signature of the id by the secret key of the portal,
	 * the same for the same file and unknown to anyone without the key.
	 */
	public function mirrorCode(int $fileId): string
	{
		$signature = (new Signer(new HmacAlgorithm('sha256')))->getSignature((string)$fileId, self::CODE_SALT);

		return self::CODE_PREFIX . substr($signature, 0, 20 - strlen(self::CODE_PREFIX));
	}

	/**
	 * Mirrors of the files that are attached to the document, in one query.
	 *
	 * @param int[] $fileIds
	 * @return array<int, int> fileId => attachedObjectId
	 */
	public function findAttached(int $documentId, array $fileIds): array
	{
		$fileIds = self::normalizeIds($fileIds);
		if ($documentId <= 0 || $fileIds === [])
		{
			return [];
		}

		$storageId = $this->findStorageId();
		if ($storageId === null)
		{
			return [];
		}

		$fileIdsByCode = $this->fileIdsByCode($fileIds);
		$rows = AttachedObject::getList([
			'select' => ['ID', 'MIRROR_CODE' => 'OBJECT.UNIQUE_CODE'],
			'filter' => [
				'=MODULE_ID' => self::MODULE_ID,
				'=ENTITY_TYPE' => $this->diskGateway->resolveStoredEntityType(),
				'=ENTITY_ID' => $documentId,
				'=OBJECT.STORAGE_ID' => $storageId,
				'@OBJECT.UNIQUE_CODE' => array_keys($fileIdsByCode),
			],
			'order' => ['ID' => 'ASC'],
		]);

		$attached = [];
		while ($row = $rows->fetch())
		{
			// The same mirror attached twice by a race answers the same: the oldest one is kept.
			$attached[$fileIdsByCode[(string)$row['MIRROR_CODE']]] ??= (int)$row['ID'];
		}

		return $attached;
	}

	/**
	 * Mirror objects of the files, attached or not, in one query.
	 *
	 * @param int[] $fileIds
	 * @return array<int, int[]> fileId => objectIds
	 */
	public function findObjects(array $fileIds): array
	{
		$fileIds = self::normalizeIds($fileIds);
		if ($fileIds === [])
		{
			return [];
		}

		$storageId = $this->findStorageId();
		if ($storageId === null)
		{
			return [];
		}

		$fileIdsByCode = $this->fileIdsByCode($fileIds);
		$rows = File::getList([
			'select' => ['ID', 'UNIQUE_CODE'],
			'filter' => [
				'=STORAGE_ID' => $storageId,
				'@UNIQUE_CODE' => array_keys($fileIdsByCode),
			],
			'order' => ['ID' => 'ASC'],
		]);

		$objects = [];
		while ($row = $rows->fetch())
		{
			$objects[$fileIdsByCode[(string)$row['UNIQUE_CODE']]][] = (int)$row['ID'];
		}

		return $objects;
	}

	/**
	 * Adds the mirror object of the file to the storage of note, creating the storage and the folder of the
	 * month when they are missing. Disk owns a clone sharing the physical bytes with the original.
	 */
	public function addObject(int $fileId, string $name, int $size): MirrorAddOutcome
	{
		if ($fileId <= 0 || !$this->isAvailable())
		{
			return MirrorAddOutcome::failed();
		}

		try
		{
			$storage = Driver::getInstance()->addStorageIfNotExist([
				'NAME' => self::STORAGE_ENTITY_ID,
				'MODULE_ID' => self::MODULE_ID,
				'ENTITY_TYPE' => NoteMirrorProxyType::class,
				'ENTITY_ID' => self::STORAGE_ENTITY_ID,
				'USE_INTERNAL_RIGHTS' => false,
			]);
			if ($storage === null)
			{
				$this->warn('the storage of mirrors could not be created', ['fileId' => $fileId]);

				return MirrorAddOutcome::failed();
			}

			self::$storageId = (int)$storage->getId();

			$folder = $this->resolveMonthFolder($storage);
			if ($folder === null)
			{
				$this->warn('the folder of the month could not be created', ['fileId' => $fileId]);

				return MirrorAddOutcome::failed();
			}

			$cloneId = $this->cloneFile($fileId);
			if ($cloneId === null)
			{
				$this->warn('the file could not be cloned', ['fileId' => $fileId]);

				return MirrorAddOutcome::failed();
			}

			$errorCodes = [];
			$file = null;
			try
			{
				$file = $this->addFileToFolder(
					$folder,
					[
						'FILE_ID' => $cloneId,
						File::FILE_OWNERSHIP_DATA_KEY => File::FILE_OWNERSHIP_OWNED,
						'SIZE' => $size,
						'NAME' => $this->buildName($fileId, $name),
						'UNIQUE_CODE' => $this->mirrorCode($fileId),
						'CREATED_BY' => SystemUser::SYSTEM_USER_ID,
						'DISABLE_AUTO_BIZPROC' => true,
						'DISABLE_RECENTLY_USED' => true,
					],
					$errorCodes,
				);
			}
			finally
			{
				if ($file === null)
				{
					\CFile::Delete($cloneId);
				}
			}
		}
		catch (\Throwable $exception)
		{
			$this->warn('adding the mirror threw', ['fileId' => $fileId, 'codes' => [$exception::class]]);

			return MirrorAddOutcome::failed();
		}

		if ($file !== null)
		{
			return MirrorAddOutcome::added((int)$file->getId());
		}

		$this->warn('adding the mirror was refused', ['fileId' => $fileId, 'codes' => $errorCodes]);

		$formatCodes = [File::ERROR_FORMAT_RESTRICTED, File::ERROR_FORMAT_NOT_VERIFIED];

		return array_intersect($errorCodes, $formatCodes) !== []
			? MirrorAddOutcome::formatRestricted()
			: MirrorAddOutcome::failed()
		;
	}

	/**
	 * Attaches the mirror to the document read-only, on behalf of the system user.
	 *
	 * @return int|null the attachment id
	 */
	public function attach(int $objectId, int $documentId): ?int
	{
		if ($objectId <= 0 || $documentId <= 0 || !$this->isAvailable())
		{
			return null;
		}

		try
		{
			$file = File::loadById($objectId);
			if ($file === null)
			{
				$this->warn('the mirror to attach is missing', ['objectId' => $objectId]);

				return null;
			}

			$attachedObject = $file->attachToEntity(
				[
					'id' => $documentId,
					'type' => DocumentConnector::ENTITY_TYPE,
				],
				[
					// Nobody writes to a mirror through its attachment, an editor of the document included.
					'isEditable' => false,
					'allowEdit' => false,
					'createdBy' => SystemUser::SYSTEM_USER_ID,
				],
			);
		}
		catch (\Throwable $exception)
		{
			$this->warn('attaching the mirror threw', ['objectId' => $objectId, 'codes' => [$exception::class]]);

			return null;
		}

		if ($attachedObject === null)
		{
			$this->warn('attaching the mirror was refused', [
				'objectId' => $objectId,
				'codes' => self::errorCodes($file->getErrors()),
			]);

			return null;
		}

		return (int)$attachedObject->getId();
	}

	/**
	 * Deletes the mirror, its attachments and its clone of b_file. The original keeps the shared bytes.
	 * An object outside the storage of note is never touched.
	 */
	public function deleteObject(int $objectId): MirrorDeleteOutcome
	{
		if ($objectId <= 0 || !$this->isAvailable())
		{
			return MirrorDeleteOutcome::Missing;
		}

		try
		{
			$file = File::loadById($objectId);
			if ($file === null)
			{
				return MirrorDeleteOutcome::Missing;
			}

			$storageId = $this->findStorageId();
			if ($storageId === null || (int)$file->getStorageId() !== $storageId)
			{
				return MirrorDeleteOutcome::Foreign;
			}

			if ($file->delete(SystemUser::SYSTEM_USER_ID))
			{
				return MirrorDeleteOutcome::Deleted;
			}

			$this->warn('deleting the mirror was refused', [
				'objectId' => $objectId,
				'fileId' => (int)$file->getFileId(),
				'codes' => self::errorCodes($file->getErrors()),
			]);
		}
		catch (\Throwable $exception)
		{
			$this->warn('deleting the mirror threw', ['objectId' => $objectId, 'codes' => [$exception::class]]);
		}

		return MirrorDeleteOutcome::Failed;
	}

	protected function cloneFile(int $fileId): ?int
	{
		return \CFile::CloneFile($fileId);
	}

	/**
	 * @param int[] $fileIds
	 * @return array<string, int>
	 */
	private function fileIdsByCode(array $fileIds): array
	{
		$map = [];
		foreach ($fileIds as $fileId)
		{
			$map[$this->mirrorCode($fileId)] = $fileId;
		}

		return $map;
	}

	/**
	 * The one place a mirror object is written. Disk reports a refusal on the folder, so its codes are handed back.
	 *
	 * @param array<string, mixed> $data
	 * @param string[] $errorCodes
	 */
	protected function addFileToFolder(Folder $folder, array $data, array &$errorCodes): ?File
	{
		$file = $folder->addFile($data, [], false);
		if ($file === null)
		{
			$errorCodes = self::errorCodes($folder->getErrors());
		}

		return $file;
	}

	private function resolveMonthFolder(Storage $storage): ?Folder
	{
		$root = $storage->getRootObject();
		if ($root === null)
		{
			return null;
		}

		$name = date('Y-m');
		$filter = ['=NAME' => $name, '=PARENT_ID' => (int)$root->getId(), '=STORAGE_ID' => (int)$storage->getId()];

		$folder = Folder::load($filter);
		if ($folder instanceof Folder)
		{
			return $folder;
		}

		$folder = $root->addSubFolder(['NAME' => $name, 'CREATED_BY' => SystemUser::SYSTEM_USER_ID]);
		if ($folder instanceof Folder)
		{
			return $folder;
		}

		// A parallel request has just created it.
		$folder = Folder::load($filter);

		return $folder instanceof Folder ? $folder : null;
	}

	/**
	 * "{fileId}-{name}": unique within the folder by itself, so Disk checks it with one query and never has to pick
	 * a "(N)" suffix. A long name is cut, the extension kept: it is what Disk tells an HTML file by.
	 */
	private function buildName(int $fileId, string $name): string
	{
		$name = (string)Text::correctFilename($name);
		$prefix = $fileId . '-';
		$extension = (string)pathinfo($name, PATHINFO_EXTENSION);
		$suffix = $extension !== '' ? '.' . $extension : '';
		$base = $suffix !== '' ? mb_substr($name, 0, -mb_strlen($suffix)) : $name;

		$room = self::MAX_NAME_LENGTH - mb_strlen($prefix) - mb_strlen($suffix);
		if ($room < 1)
		{
			return mb_substr($prefix . $name, 0, self::MAX_NAME_LENGTH);
		}

		return $prefix . mb_substr($base, 0, $room) . $suffix;
	}

	/**
	 * @param int[] $ids
	 * @return int[]
	 */
	private static function normalizeIds(array $ids): array
	{
		return array_values(array_unique(array_filter(
			array_map('intval', $ids),
			static fn(int $id): bool => $id > 0,
		)));
	}

	/**
	 * @param \Bitrix\Main\Error[] $errors
	 * @return string[]
	 */
	private static function errorCodes(array $errors): array
	{
		return array_values(array_map(static fn($error): string => (string)$error->getCode(), $errors));
	}

	/**
	 * @param array<string, mixed> $context
	 */
	private function warn(string $message, array $context): void
	{
		$context['codes'] = implode(',', $context['codes'] ?? []);
		$this->getLogger()->warning(
			'Disk mirror: ' . $message . ': fileId={fileId}, objectId={objectId}, codes={codes}',
			$context + ['fileId' => 0, 'objectId' => 0],
		);
	}

	private function getLogger(): LoggerInterface
	{
		$this->logger ??= (new LoggerFactory())->createById(self::LOGGER_ID, [], false) ?? new NullLogger();

		return $this->logger;
	}
}
