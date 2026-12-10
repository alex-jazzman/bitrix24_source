<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Main\SystemException;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Repository\DocumentUpdateRepository;
use Bitrix\Note\Internal\Repository\TemplateRepository;
use Bitrix\Note\Internal\Service\Collaboration\DocumentLockService;
use Bitrix\Note\Internal\Service\RecycleBin\HardDeleteService;

/**
 * Takes back a save of {@see SaveTemplateCommand}: only for the person who did it, only for a short while
 * after it, only while nobody has changed the template since - collaborative patches not yet settled into
 * EDITED_AT included. The template is deleted for good, past the recycle bin; the last word on "nobody has
 * changed it" is said under the document lock that compaction and overwrite share, right before the delete.
 */
class UndoTemplateCommand extends AbstractCommand
{
	public const ERROR_NOT_FOUND = 'NOTE_TEMPLATE_NOT_FOUND';
	public const ERROR_UNDO_EXPIRED = 'NOTE_TEMPLATE_UNDO_EXPIRED';
	public const ERROR_UNDO_UNAVAILABLE = 'NOTE_TEMPLATE_UNDO_UNAVAILABLE';

	// How long after a save its author may still take it back.
	public const UNDO_WINDOW_SECONDS = 900;

	private const LOCK_TIMEOUT_SECONDS = 10;

	public function __construct(
		private readonly int $templateId,
		private readonly int $userId,
		private readonly TemplateRepository $templateRepository = new TemplateRepository(),
		private readonly HardDeleteService $hardDeleteService = new HardDeleteService(),
		private readonly DocumentUpdateRepository $updateRepository = new DocumentUpdateRepository(),
		private readonly DocumentLockService $lockService = new DocumentLockService(),
	)
	{
	}

	protected function execute(): Result
	{
		$refusal = $this->refuseSaveUndo($this->templateRepository->getById($this->templateId));
		if ($refusal !== null)
		{
			return $refusal;
		}

		$templateId = $this->templateId;
		if (!$this->lockService->acquireLock($templateId, self::LOCK_TIMEOUT_SECONDS))
		{
			throw new SystemException('Could not acquire the document lock for the template undo');
		}

		try
		{
			// Asked again under the lock: compaction may have settled an edit since the first read.
			$refusal = $this->refuseSaveUndo($this->templateRepository->getById($templateId))
				?? $this->refuseUnsettledEdits($templateId)
			;
			if ($refusal !== null)
			{
				return $refusal;
			}

			$preparedLinkChange = $this->hardDeleteService->prepareDelete([$templateId]);

			$connection = Application::getConnection();
			$connection->startTransaction();
			try
			{
				$cleanup = $this->hardDeleteService->deleteByDocumentIds([$templateId], $preparedLinkChange);
				$connection->commitTransaction();
			}
			catch (\Throwable $exception)
			{
				$connection->rollbackTransaction();

				throw $exception;
			}
		}
		finally
		{
			$this->lockService->releaseLock($templateId);
		}

		$this->hardDeleteService->runPostCommitCleanup($cleanup['fileIds'], $cleanup['documentIds']);

		return (new Result())->setData(['templateId' => $templateId]);
	}

	/**
	 * A new template is taken back by the one who saved it, soon after, while it is just as it was saved:
	 * not edited, not in the recycle bin.
	 *
	 * @param array<string, mixed>|null $template
	 */
	private function refuseSaveUndo(?array $template): ?Result
	{
		if ($template === null)
		{
			return $this->error('The template is not found', self::ERROR_NOT_FOUND);
		}

		if ((int)$template['CREATED_BY'] !== $this->userId || !$this->isWithinWindow($template['CREATED_AT']))
		{
			return $this->error('The save of the template can no longer be undone', self::ERROR_UNDO_UNAVAILABLE);
		}

		if ($template['IN_RECYCLE_BIN'] || $template['EDITED_AT'] !== null)
		{
			return $this->error('The template was changed after it was saved', self::ERROR_UNDO_EXPIRED);
		}

		return null;
	}

	/**
	 * Patches accepted from co-editors are an edit of the template before compaction turns them into
	 * EDITED_AT.
	 */
	private function refuseUnsettledEdits(int $templateId): ?Result
	{
		if ($this->updateRepository->hasAnyByDocumentId($templateId))
		{
			return $this->error('The template has changes that are not saved yet', self::ERROR_UNDO_EXPIRED);
		}

		return null;
	}

	private function isWithinWindow(mixed $doneAt): bool
	{
		return $doneAt instanceof DateTime && time() - $doneAt->getTimestamp() <= self::UNDO_WINDOW_SECONDS;
	}

	private function error(string $message, string $code): Result
	{
		return (new Result())->addError(new Error($message, $code));
	}
}
