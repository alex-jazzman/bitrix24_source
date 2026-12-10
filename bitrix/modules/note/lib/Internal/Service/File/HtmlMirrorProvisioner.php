<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\File;

use Bitrix\Main\Application;
use Bitrix\Main\Diag\LoggerFactory;
use Bitrix\Note\Internal\Integration\Disk\DiskMirrorGateway;
use Bitrix\Note\Internal\Integration\Disk\Mirror\MirrorAddOutcome;
use Bitrix\Note\Internal\Repository\DocumentFileLinkRepository;
use Psr\Log\LoggerInterface;
use Psr\Log\NullLogger;

/**
 * Makes the mirror of a note HTML file step by step and attaches it to the document, from the system user.
 *
 * Nothing is rolled back: whatever step fails, what is done stays, and the next call takes only the steps that
 * are left. The barrier against a second mirror is the unique code of the object on Disk, not the named lock -
 * the lock only makes a parallel request wait more often instead of running into the barrier. File::delete is
 * never called here: it would take the b_file of note with it.
 *
 * Not final: a lock that is not granted cannot be produced on demand, so tests replace it.
 */
class HtmlMirrorProvisioner
{
	private const LOCK_TIMEOUT = 5;

	/** The portal's format policy refuses mirrors: asked once per hit, it refuses the rest of the hit too. */
	private static bool $formatRestricted = false;

	private ?LoggerInterface $logger;

	public function __construct(
		private readonly DiskMirrorGateway $mirrorGateway = new DiskMirrorGateway(),
		private readonly DocumentFileLinkRepository $linkRepository = new DocumentFileLinkRepository(),
		private readonly FileDiskMirrorService $fileDiskMirrorService = new FileDiskMirrorService(),
		?LoggerInterface $logger = null,
	)
	{
		$this->logger = $logger;
	}

	public static function resetHitState(): void
	{
		self::$formatRestricted = false;
	}

	/**
	 * @return int|null the attachment of the mirror to the document; null - unavailable for now
	 */
	public function provision(int $fileId, int $documentId, string $name, int $size): ?int
	{
		if ($fileId <= 0 || $documentId <= 0 || self::$formatRestricted)
		{
			return null;
		}

		$lockName = 'note_html_mirror_' . $fileId;
		$locked = $this->lock($lockName);

		try
		{
			return $this->provisionSteps($fileId, $documentId, $name, $size);
		}
		catch (\Throwable $exception)
		{
			$this->warn('creating the mirror threw', $fileId, $exception::class);

			return null;
		}
		finally
		{
			if ($locked)
			{
				$this->unlock($lockName);
			}
		}
	}

	protected function lock(string $name): bool
	{
		try
		{
			return (bool)Application::getConnection()->lock($name, self::LOCK_TIMEOUT);
		}
		catch (\Throwable)
		{
			return false;
		}
	}

	protected function unlock(string $name): void
	{
		try
		{
			Application::getConnection()->unlock($name);
		}
		catch (\Throwable)
		{
		}
	}

	private function provisionSteps(int $fileId, int $documentId, string $name, int $size): ?int
	{
		// A parallel request that held the lock may have finished the whole job.
		$attachedId = $this->mirrorGateway->findAttached($documentId, [$fileId])[$fileId] ?? null;
		if ($attachedId !== null)
		{
			return $attachedId;
		}

		$objectId = $this->findObject($fileId);
		if ($objectId === null)
		{
			$objectId = $this->addObject($fileId, $name, $size);
			if ($objectId === null)
			{
				return null;
			}
		}

		$attachedId = $this->mirrorGateway->attach($objectId, $documentId);
		if ($attachedId === null)
		{
			$this->warn('the mirror was not attached, the object is kept', $fileId, 'attach');

			return null;
		}

		// The file may have been unlinked or deleted meanwhile: the cleanup does not take this lock.
		if (!$this->linkRepository->isLinked($documentId, $fileId) || !\CFile::GetByID($fileId)->Fetch())
		{
			$this->fileDiskMirrorService->deleteFiles([$fileId]);

			return null;
		}

		return $attachedId;
	}

	private function addObject(int $fileId, string $name, int $size): ?int
	{
		$outcome = $this->mirrorGateway->addObject($fileId, $name, $size);
		if ($outcome->isAdded())
		{
			return $outcome->objectId;
		}

		if ($outcome->status === MirrorAddOutcome::FORMAT_RESTRICTED)
		{
			self::$formatRestricted = true;
			$this->warn('the format policy of the portal refuses mirrors for the rest of the hit', $fileId, 'format');

			return null;
		}

		// Refused on the unique code: a parallel request has added the mirror first.
		$objectId = $this->findObject($fileId);
		if ($objectId === null)
		{
			$this->warn('the mirror was not added', $fileId, $outcome->status);
		}

		return $objectId;
	}

	private function findObject(int $fileId): ?int
	{
		$objectIds = $this->mirrorGateway->findObjects([$fileId])[$fileId] ?? [];

		return $objectIds !== [] ? min($objectIds) : null;
	}

	/**
	 * Never throws: a broken log must not turn a mirror that is there into an error.
	 */
	private function warn(string $message, int $fileId, string $reason): void
	{
		try
		{
			$this->logger ??= (new LoggerFactory())->createById(DiskMirrorGateway::LOGGER_ID, [], false)
				?? new NullLogger()
			;
			$this->logger->warning(
				'HTML mirror: ' . $message . ': fileId={fileId}, reason={reason}',
				['fileId' => $fileId, 'reason' => $reason],
			);
		}
		catch (\Throwable)
		{
		}
	}
}
