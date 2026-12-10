<?php

declare(strict_types=1);

namespace Bitrix\Note\Internal\Service\File;

use Bitrix\Main\Diag\LoggerFactory;
use Bitrix\Note\Internal\Integration\Disk\DiskMirrorGateway;
use Bitrix\Note\Internal\Integration\Disk\Mirror\MirrorDeleteOutcome;
use Bitrix\Note\Internal\Service\DocumentFileService;
use Bitrix\Note\Internal\Util\IdNormalizer;
use Psr\Log\LoggerInterface;
use Psr\Log\NullLogger;

/**
 * Physical deletion of note files, mirrors included.
 *
 * Disk removes each mirror and its clone; the original is always deleted afterwards. When a clone remains,
 * main keeps the physical bytes until the last reference is gone.
 */
class FileDiskMirrorService
{
	private ?LoggerInterface $logger;

	public function __construct(
		private readonly DiskMirrorGateway $mirrorGateway = new DiskMirrorGateway(),
		private readonly DocumentFileService $documentFileService = new DocumentFileService(),
		?LoggerInterface $logger = null,
	)
	{
		$this->logger = $logger;
	}

	/**
	 * @param int[] $fileIds
	 * @return array{deleted: int[], rejected: int[], failed: int[]} rejected - not files of note, left alone;
	 *   failed - the file could not be checked or CFile::Delete itself threw, the caller keeps what refers to it
	 */
	public function deleteFiles(array $fileIds): array
	{
		$outcome = ['deleted' => [], 'rejected' => [], 'failed' => []];

		$asked = IdNormalizer::normalize($fileIds);
		if ($asked === [])
		{
			return $outcome;
		}

		[$noteFileIds, $outcome['failed']] = $this->validate($asked);
		$outcome['rejected'] = array_values(array_diff($asked, $noteFileIds, $outcome['failed']));
		$objectsByFileId = $this->findObjects($noteFileIds);

		foreach ($noteFileIds as $fileId)
		{
			$objectIds = $objectsByFileId[$fileId] ?? [];
			$this->deleteObjects($fileId, $objectIds);

			try
			{
				\CFile::Delete($fileId);
				$outcome['deleted'][] = $fileId;
			}
			catch (\Throwable $exception)
			{
				$outcome['failed'][] = $fileId;
				$this->warn('b_file was not deleted', $fileId, 0, $exception->getMessage());
			}
		}

		return $outcome;
	}

	/**
	 * The files of note among those asked. When the batch check fails, every file is checked on its own, so that
	 * one failure costs one file rather than the batch: a file whose check fails too is never deleted unchecked,
	 * it goes to failed, and the caller keeps what refers to it.
	 *
	 * @param int[] $fileIds
	 * @return array{0: int[], 1: int[]} the files of note and the files that could not be checked
	 */
	private function validate(array $fileIds): array
	{
		try
		{
			return [$this->documentFileService->getValidatedNoteFileIds($fileIds), []];
		}
		catch (\Throwable $exception)
		{
			$this->warn('files were not checked as a batch, checking one by one', 0, 0, $exception->getMessage());
		}

		$noteFileIds = [];
		$failed = [];
		foreach ($fileIds as $fileId)
		{
			try
			{
				if ($this->documentFileService->getValidatedNoteFile($fileId) !== null)
				{
					$noteFileIds[] = $fileId;
				}
			}
			catch (\Throwable $exception)
			{
				$failed[] = $fileId;
				$this->warn('file was not checked, left in place', $fileId, 0, $exception->getMessage());
			}
		}

		return [$noteFileIds, $failed];
	}

	/**
	 * @param int[] $fileIds
	 * @return array<int, int[]>
	 */
	private function findObjects(array $fileIds): array
	{
		if ($fileIds === [])
		{
			return [];
		}

		try
		{
			return $this->mirrorGateway->findObjects($fileIds);
		}
		catch (\Throwable $exception)
		{
			$this->warn('mirrors were not looked up, deleting b_file directly', 0, 0, $exception->getMessage());

			return [];
		}
	}

	/**
	 * @param int[] $objectIds
	 */
	private function deleteObjects(int $fileId, array $objectIds): void
	{
		foreach ($objectIds as $objectId)
		{
			try
			{
				$result = $this->mirrorGateway->deleteObject($objectId);
			}
			catch (\Throwable $exception)
			{
				$this->warn(
					'mirror was not deleted, deleting b_file directly',
					$fileId,
					$objectId,
					$exception->getMessage(),
				);

				continue;
			}

			if ($result !== MirrorDeleteOutcome::Deleted)
			{
				$this->warn('mirror was not deleted, deleting b_file directly', $fileId, $objectId, $result->value);
			}
		}
	}

	/**
	 * Never throws: a broken log must not stop the b_file from being deleted, nor the files after it.
	 */
	private function warn(string $message, int $fileId, int $objectId, string $reason): void
	{
		try
		{
			$this->logger ??= (new LoggerFactory())->createById(DiskMirrorGateway::LOGGER_ID, [], false)
				?? new NullLogger()
			;
			$this->logger->warning(
				'Disk mirror: ' . $message . ': fileId={fileId}, objectId={objectId}, reason={reason}',
				['fileId' => $fileId, 'objectId' => $objectId, 'reason' => $reason],
			);
		}
		catch (\Throwable)
		{
		}
	}
}
