<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Controller;

use Bitrix\Main\Command\Exception\CommandException;
use Bitrix\Main\Config\Feature;
use Bitrix\Main\Engine\ActionFilter\CloseSession;
use Bitrix\Main\Engine\ActionFilter\HttpMethod;
use Bitrix\Main\Engine\Controller;
use Bitrix\Main\Error;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Result;
use Bitrix\Main\SystemException;
use Bitrix\Note\Infrastructure\Controller\Param\DuplicateDocumentInput;
use Bitrix\Note\Internal\Config\Feature\Templates;
use Bitrix\Note\Internal\Model\Document;
use Bitrix\Note\Internal\Service\Document\Duplicate\DocumentDuplicateService;
use Bitrix\Note\Public\Command\CreateDocumentFromTemplateCommand;
use Bitrix\Note\Public\Command\CreateTemplateCommand;
use Bitrix\Note\Public\Command\PrepareTemplateApplyCommand;
use Bitrix\Note\Public\Command\SaveTemplateCommand;
use Bitrix\Note\Public\Command\SetTemplateVisibilityCommand;
use Bitrix\Note\Public\Command\UndoTemplateCommand;
use Bitrix\Note\Public\Provider\TemplateProvider;

/**
 * Article templates: the "Mine" and "All" lists a person picks from, saving an article as a new template and
 * taking the save back, a blank template, the visibility switch, and getting a template ready to go into an
 * article or a new one. Every right is decided by the commands and the provider behind it; off, the feature
 * switch refuses every action.
 */
class TemplateController extends Controller
{
	public const ERROR_DISABLED = 'NOTE_TEMPLATES_DISABLED';
	public const ERROR_FAILED = 'NOTE_TEMPLATE_FAILED';

	private const KNOWN_ERRORS = [
		SaveTemplateCommand::ERROR_EMPTY,
		SaveTemplateCommand::ERROR_COPY_FAILED,
		SaveTemplateCommand::ERROR_SOURCE_NOT_ALLOWED,
		SaveTemplateCommand::ERROR_ACCESS_DENIED,
		SaveTemplateCommand::ERROR_READ_ONLY,
		UndoTemplateCommand::ERROR_NOT_FOUND,
		UndoTemplateCommand::ERROR_UNDO_EXPIRED,
		UndoTemplateCommand::ERROR_UNDO_UNAVAILABLE,
		PrepareTemplateApplyCommand::ERROR_NOT_SYNCED,
		CreateDocumentFromTemplateCommand::ERROR_PARENT_INVALID,
	];

	protected function getDefaultPreFilters(): array
	{
		return array_merge(
			parent::getDefaultPreFilters(),
			[
				new ActionFilter\NoteAccess(),
			],
		);
	}

	public function configureActions(): array
	{
		// Every action but the list and get writes; a save or an apply copies files and may take long, so it lets
		// the other requests of the session through meanwhile.
		return [
			'save' => [
				'+prefilters' => [new HttpMethod([HttpMethod::METHOD_POST]), new CloseSession()],
			],
			'prepareApply' => [
				'+prefilters' => [new HttpMethod([HttpMethod::METHOD_POST]), new CloseSession()],
			],
			'createDocument' => [
				'+prefilters' => [new HttpMethod([HttpMethod::METHOD_POST]), new CloseSession()],
			],
			'create' => [
				'+prefilters' => [new HttpMethod([HttpMethod::METHOD_POST])],
			],
			'setVisibility' => [
				'+prefilters' => [new HttpMethod([HttpMethod::METHOD_POST])],
			],
			'undoSave' => [
				'+prefilters' => [new HttpMethod([HttpMethod::METHOD_POST])],
			],
		];
	}

	/**
	 * A page of a tab of the window of templates.
	 *
	 * @param string $scope TemplateProvider::SCOPE_MINE or TemplateProvider::SCOPE_ALL
	 * @param array|null $cursor the nextCursor of the previous page, as it came; none asks for the first one
	 */
	public function listAction(
		string $scope = TemplateProvider::SCOPE_MINE,
		string $query = '',
		?array $cursor = null,
	): ?array
	{
		if (!$this->assertEnabled())
		{
			return null;
		}

		if (!in_array($scope, [TemplateProvider::SCOPE_MINE, TemplateProvider::SCOPE_ALL], true))
		{
			return $this->fail(self::ERROR_FAILED);
		}

		return (new TemplateProvider())->listForUser($this->userId(), $scope, $query, $cursor);
	}

	/**
	 * One template as a card of the list, or null when the person does not see it there (gone, in the
	 * recycle bin, or somebody's private one).
	 */
	public function getAction(int $templateId): ?array
	{
		if (!$this->assertEnabled())
		{
			return null;
		}

		return ['template' => (new TemplateProvider())->getForUser($this->userId(), $templateId)];
	}

	/**
	 * Saves the article as a new private template of the person.
	 *
	 * @param string $assets `{"fileIds": [...], "diskObjectIds": [...]}` of the snapshot, as for a duplicate
	 */
	public function saveAction(
		int $sourceDocumentId,
		string $markdown,
		string $assets,
		string $snapshotMode,
	): ?array
	{
		if (!$this->assertEnabled())
		{
			return null;
		}

		$input = DuplicateDocumentInput::parse($assets, $snapshotMode);
		if ($input === null)
		{
			return $this->fail(SaveTemplateCommand::ERROR_COPY_FAILED);
		}

		return $this->runCommand(new SaveTemplateCommand(
			$sourceDocumentId,
			$markdown,
			$input->fileIds,
			$input->diskObjectIds,
			$input->snapshotMode,
			$this->userId(),
		))?->getData();
	}

	/**
	 * A blank private template of the person.
	 */
	public function createAction(): ?array
	{
		if (!$this->assertEnabled())
		{
			return null;
		}

		return $this->runCommand(new CreateTemplateCommand($this->userId()))?->getData();
	}

	public function setVisibilityAction(int $templateId, bool $isPublic): ?array
	{
		if (!$this->assertEnabled())
		{
			return null;
		}

		return $this->runCommand(new SetTemplateVisibilityCommand($templateId, $isPublic, $this->userId()))?->getData();
	}

	public function undoSaveAction(int $templateId): ?array
	{
		if (!$this->assertEnabled())
		{
			return null;
		}

		return $this->runCommand(new UndoTemplateCommand($templateId, $this->userId())) !== null ? [] : null;
	}

	/**
	 * @param string|null $markdown the client's snapshot of the template, as the preview shows it; with it,
	 *                              $assets and $snapshotMode as for a save
	 */
	public function prepareApplyAction(
		int $templateId,
		int $targetDocumentId,
		?string $markdown = null,
		string $assets = '',
		string $snapshotMode = '',
	): ?array
	{
		if (!$this->assertEnabled())
		{
			return null;
		}

		$input = null;
		if ($markdown !== null)
		{
			$input = DuplicateDocumentInput::parse($assets, $snapshotMode);
			if ($input === null)
			{
				return $this->fail(self::ERROR_FAILED);
			}
		}

		// The save message of a failed copy names the wrong action here: the generic failure tells it.
		return $this->runCommand(
			new PrepareTemplateApplyCommand(
				$templateId,
				$targetDocumentId,
				$this->userId(),
				$markdown,
				$input?->fileIds ?? [],
				$input?->diskObjectIds ?? [],
				$input?->snapshotMode ?? DocumentDuplicateService::SNAPSHOT_COLLABORATIVE,
			),
			[SaveTemplateCommand::ERROR_COPY_FAILED],
		)?->getData();
	}

	/**
	 * An article made ready out of the template, last at the root of the base or under $parentId.
	 *
	 * @param string|null $markdown the client's snapshot of the template, as for prepareApply
	 * @return array|null the meta of the article, as the create of a document answers it
	 */
	public function createDocumentAction(
		int $templateId,
		int $collectionId,
		?int $parentId = null,
		?string $markdown = null,
		string $assets = '',
		string $snapshotMode = '',
	): ?array
	{
		if (!$this->assertEnabled())
		{
			return null;
		}

		$input = null;
		if ($markdown !== null)
		{
			$input = DuplicateDocumentInput::parse($assets, $snapshotMode);
			if ($input === null)
			{
				return $this->fail(self::ERROR_FAILED);
			}
		}

		$result = $this->runCommand(
			new CreateDocumentFromTemplateCommand(
				$templateId,
				$collectionId,
				$parentId,
				$this->userId(),
				$markdown,
				$input?->fileIds ?? [],
				$input?->diskObjectIds ?? [],
				$input?->snapshotMode ?? DocumentDuplicateService::SNAPSHOT_COLLABORATIVE,
			),
			[SaveTemplateCommand::ERROR_COPY_FAILED],
		);
		$document = $result?->getData()['document'] ?? null;
		if (!$document instanceof Document)
		{
			return null;
		}

		return [
			'id' => (int)$document->getId(),
			'collectionId' => (int)$document->getCollectionId(),
			'parentId' => $document->getParentId() !== null ? (int)$document->getParentId() : null,
			'title' => (string)$document->getTitle(),
			'emoji' => $document->getEmoji(),
			'position' => (int)$document->getPosition(),
			'isArchived' => false,
			'isTitleDefault' => false,
			// The rows of the level the server renumbered to make room at its end, the new article among them.
			'affectedPositions' => $result->getData()['affectedPositions'] ?? [],
		];
	}

	/**
	 * The command's own refusal goes out under its code; anything that broke on the way is one failure.
	 *
	 * @param string[] $genericCodes refusals answered as the generic failure all the same
	 */
	private function runCommand(
		SaveTemplateCommand
		|CreateTemplateCommand
		|SetTemplateVisibilityCommand
		|UndoTemplateCommand
		|PrepareTemplateApplyCommand
		|CreateDocumentFromTemplateCommand $command,
		array $genericCodes = [],
	): ?Result
	{
		try
		{
			$result = $command->run();
		}
		catch (CommandException|SystemException)
		{
			return $this->fail(self::ERROR_FAILED);
		}

		if ($result->isSuccess())
		{
			return $result;
		}

		$code = (string)$result->getErrors()[0]->getCode();

		$known = in_array($code, self::KNOWN_ERRORS, true) && !in_array($code, $genericCodes, true);

		return $this->fail($known ? $code : self::ERROR_FAILED);
	}

	private function assertEnabled(): bool
	{
		if (Feature::isEnabled(Templates::class))
		{
			return true;
		}

		$this->fail(self::ERROR_DISABLED);

		return false;
	}

	private function fail(string $code): null
	{
		$this->addError(new Error((string)Loc::getMessage($code), $code));

		return null;
	}

	private function userId(): int
	{
		return (int)$this->getCurrentUser()->getId();
	}
}
