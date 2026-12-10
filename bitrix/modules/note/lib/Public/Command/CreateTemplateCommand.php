<?php

declare(strict_types=1);

namespace Bitrix\Note\Public\Command;

use Bitrix\Main\Application;
use Bitrix\Main\Command\AbstractCommand;
use Bitrix\Main\Result;
use Bitrix\Main\SystemException;
use Bitrix\Main\Type\DateTime;
use Bitrix\Note\Internal\Model\DocumentTable;
use Bitrix\Note\Internal\Repository\DocumentRepository;
use Bitrix\Note\Internal\Repository\TemplateRepository;
use Bitrix\Note\Internal\Service\Template\TemplateChangeTracker;
use Bitrix\Note\Internal\Service\Template\TemplateService;
use Bitrix\Note\Internal\Service\Template\TemplatesCollection;

/**
 * A blank private template of the person, born untitled and empty the way a new article is: it is filled in
 * the editor. Like a save, nothing here writes history, pushes the tree or announces a lifecycle event.
 */
class CreateTemplateCommand extends AbstractCommand
{
	public function __construct(
		private readonly int $userId,
		private readonly DocumentRepository $documentRepository = new DocumentRepository(),
		private readonly TemplateRepository $templateRepository = new TemplateRepository(),
		private readonly TemplateService $templateService = new TemplateService(),
		private readonly TemplateChangeTracker $changeTracker = new TemplateChangeTracker(),
		private readonly TemplatesCollection $templatesCollection = new TemplatesCollection(),
	)
	{
	}

	protected function execute(): Result
	{
		if ($this->userId <= 0)
		{
			throw new \InvalidArgumentException('A template needs an owner');
		}

		// Before the title lock: a session holds one named lock at a time on MySQL 5.6.
		$templatesCollectionId = $this->templatesCollection->ensure();

		$created = $this->templateService->createWithUniqueTitle(
			$this->userId,
			$this->templateService->untitledTitle(),
			fn(string $title): array => $this->insert($templatesCollectionId, $title),
		);

		return (new Result())->setData($created);
	}

	/**
	 * @return array{id: int, title: string}
	 */
	private function insert(int $templatesCollectionId, string $title): array
	{
		$connection = Application::getConnection();
		$connection->startTransaction();
		try
		{
			$document = DocumentTable::createObject()
				->setCollectionId($templatesCollectionId)
				->setParentId(null)
				->setTitle($title)
				->setMarkdown('')
				->setContentFormat(DocumentTable::CONTENT_FORMAT_YJS)
				->setPosition(0)
				->setIsArchived(false)
				->setIsMain(false)
				->setIsTitleDefault(false)
				->setCreatedBy($this->userId)
				->setUpdatedBy($this->userId)
				->setContentUpdatedAt(new DateTime())
				// A template has no search or link index to build.
				->setDerivedStale(false)
			;
			$saveResult = $this->documentRepository->save($document);
			if (!$saveResult->isSuccess())
			{
				throw new SystemException(
					'Failed to create template: ' . implode(', ', $saveResult->getErrorMessages())
				);
			}
			$templateId = (int)$document->getId();

			$this->templateRepository->add(
				$templateId,
				$this->userId,
				'',
				$this->changeTracker->summarize(''),
				$document->getUpdatedAt(),
			);

			$connection->commitTransaction();
		}
		catch (\Throwable $exception)
		{
			$connection->rollbackTransaction();

			throw $exception;
		}

		return ['id' => $templateId, 'title' => $title];
	}
}
