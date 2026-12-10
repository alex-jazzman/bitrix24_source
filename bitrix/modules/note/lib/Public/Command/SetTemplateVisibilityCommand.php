<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Error;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Access\Service\DocumentAccessService;
use Bitrix\Note\Internal\Integration\Pull\DocumentWatchRevoker;
use Bitrix\Note\Internal\Repository\TemplateRepository;
use Bitrix\Note\Internal\Service\Template\TemplateAccessWriter;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;

/**
 * Makes a template readable by everybody or hides it back - for its owner or a portal administrator.
 * The time of the last change stays: the list orders templates by edits, and visibility is not one.
 */
class SetTemplateVisibilityCommand extends AbstractCommand
{
	public const ERROR_NOT_FOUND = 'NOTE_TEMPLATE_NOT_FOUND';
	public const ERROR_ACCESS_DENIED = 'NOTE_ACCESS_DENIED';

	public function __construct(
		private readonly int $templateId,
		private readonly bool $public,
		private readonly int $userId,
		private readonly TemplateRepository $templateRepository = new TemplateRepository(),
		private readonly TemplateAccessWriter $accessWriter = new TemplateAccessWriter(),
		private readonly DocumentWatchRevoker $watchRevoker = new DocumentWatchRevoker(),
	)
	{
	}

	protected function execute(): Result
	{
		$template = $this->templateRepository->getById($this->templateId);
		if ($template === null || $template['IN_RECYCLE_BIN'])
		{
			return (new Result())->addError(new Error('The template is not found', self::ERROR_NOT_FOUND));
		}

		if (!DocumentAccessService::canManageTemplate($this->userId, $this->templateId))
		{
			return (new Result())->addError(new Error('Access denied', self::ERROR_ACCESS_DENIED));
		}

		$this->accessWriter->setPublic($this->templateId, $this->public);
		if (!$this->public)
		{
			$this->watchRevoker->revokeLostReaders($this->templateId, TemplatesCollection::id());
		}

		return (new Result())->setData(['id' => $this->templateId, 'isPublic' => $this->public]);
	}
}
