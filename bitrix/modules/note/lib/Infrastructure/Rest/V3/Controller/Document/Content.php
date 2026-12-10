<?php

declare(strict_types=1);

namespace Bitrix\Note\Infrastructure\Rest\V3\Controller\Document;

use Bitrix\Main\Config\Feature;
use Bitrix\Main\Engine\Action;
use Bitrix\Note\Infrastructure\Rest\V3\Access\DocumentIntent;
use Bitrix\Note\Infrastructure\Rest\V3\Access\DocumentStateResolver;
use Bitrix\Note\Infrastructure\Rest\V3\Controller\ActionFilter\NoteRestAccess;
use Bitrix\Note\Infrastructure\Rest\V3\Controller\CurrentUserAware;
use Bitrix\Note\Infrastructure\Rest\V3\Dto\ContentEditWarningDto;
use Bitrix\Note\Infrastructure\Rest\V3\Dto\DocumentContentDto;
use Bitrix\Note\Infrastructure\Rest\V3\Dto\DocumentContentEditDto;
use Bitrix\Note\Infrastructure\Rest\V3\Dto\OpaqueBlockDto;
use Bitrix\Note\Infrastructure\Rest\V3\Exceptions\Mapping\ContentErrorMapper;
use Bitrix\Note\Infrastructure\Rest\V3\Request\EditDocumentContentRequest;
use Bitrix\Note\Infrastructure\Rest\V3\Request\GetDocumentContentRequest;
use Bitrix\Note\Infrastructure\Rest\V3\Response\EditDocumentContentResponse;
use Bitrix\Note\Internal\Config\Feature\RestContentEdit;
use Bitrix\Note\Internal\Exceptions\AccessDeniedException as DomainAccessDeniedException;
use Bitrix\Note\Internal\Service\Analytics\AnalyticsDictionary;
use Bitrix\Note\Internal\Service\Analytics\AnalyticsService;
use Bitrix\Note\Public\Command\EditDocumentContentCommand;
use Bitrix\Note\Public\Dto\ContentEdit\ContentEditResult;
use Bitrix\Note\Public\Provider\DocumentContentProvider;
use Bitrix\Note\Public\Provider\Dto\DocumentContent;
use Bitrix\Note\Public\Provider\Dto\OpaqueBlockExcerpt;
use Bitrix\Note\Public\Service\AccessService;
use Bitrix\Rest\V3\Access\GrantFieldsGuard;
use Bitrix\Rest\V3\Attribute\Description;
use Bitrix\Rest\V3\Attribute\DtoType;
use Bitrix\Rest\V3\Attribute\Title;
use Bitrix\Rest\V3\Controller\RestController;
use Bitrix\Rest\V3\Dto\DtoCollection;
use Bitrix\Rest\V3\Exception\AccessDeniedException;
use Bitrix\Rest\V3\Exception\MethodNotFoundException;
use Bitrix\Rest\V3\Interaction\Response\GetResponse;

#[DtoType(DocumentContentDto::class)]
class Content extends RestController
{
	use CurrentUserAware;

	protected function getDefaultPreFilters(): array
	{
		return [
			...parent::getDefaultPreFilters(),
			new NoteRestAccess(),
		];
	}

	/**
	 * Off means "there is no such method", not "forbidden": the flag is asked before the filters and before the
	 * request is bound, so a malformed call gets the same answer as a method that does not exist. The schema is
	 * cached, so the flag is asked on every call rather than through #[Enabled].
	 */
	protected function processBeforeAction(Action $action): bool
	{
		if (!Feature::isEnabled(RestContentEdit::class))
		{
			throw new MethodNotFoundException('note.document.content.' . $action->getName());
		}

		return parent::processBeforeAction($action);
	}

	#[Title('The current text of a document')]
	#[Description(
		'Answers with the markdown the server renders from the current state of the document and the blocks '
		. 'markdown cannot express (`opaqueBlocks`: `{index, nodeType, excerpt, reasons}`). Unlike note.document.get '
		. 'it does not lag behind the editor: it is the text note.document.content.edit matches `old` against. '
		. 'A document in the legacy `json` format is refused as `NOTE_CONTENT_FORMAT_UNSUPPORTED`.',
	)]
	public function getAction(GetDocumentContentRequest $request): GetResponse
	{
		(new DocumentStateResolver())->resolve($request->id, $this->getCurrentUserId(), DocumentIntent::Read);

		try
		{
			$content = (new DocumentContentProvider())->getContent($request->id);
		}
		catch (\Throwable $exception)
		{
			throw (new ContentErrorMapper())->map($exception, $request->id);
		}

		return new GetResponse($this->toDto($content));
	}

	#[Title('Edit the text of a document')]
	#[Description(
		'Takes either `edits` - from 1 to 50 `{old, new, replaceAll?}`, every `old` matched against the text of '
		. 'note.document.content.get - or `markdown`, the new text of the whole document. The edits are applied '
		. 'together or not at all; a refusal writes nothing. Open editors get the change as the edit of a co-author. '
		. 'Answers with the text after the edit (`changed: false` when it gave the same document), its opaque '
		. 'blocks and `warnings` about what the server did to the markdown of an edit to make it a document.',
	)]
	public function editAction(EditDocumentContentRequest $request): EditDocumentContentResponse
	{
		// edits and markdown both read and write the text: a grant without it must not probe or overwrite it
		if (isset($this->processedScope))
		{
			(new GrantFieldsGuard($this->processedScope->fields, DocumentContentDto::create()->getShortName()))
				->assertAllowed(['markdown'])
			;
		}

		$resolved = (new DocumentStateResolver())->resolve(
			$request->id,
			$this->getCurrentUserId(),
			DocumentIntent::Write,
		);

		try
		{
			AccessService::assertCanEditDocument($request->id, (int)$resolved->meta->getCollectionId());
		}
		catch (DomainAccessDeniedException)
		{
			throw new AccessDeniedException();
		}

		try
		{
			$result = (new EditDocumentContentCommand(
				$request->id,
				$this->getCurrentUserId(),
				$request->edits,
				$request->markdown,
			))->run();
		}
		catch (\Throwable $exception)
		{
			throw (new ContentErrorMapper())->map($exception, $request->id);
		}

		AnalyticsService::documentUpdated(
			AnalyticsDictionary::CHANGE_TYPE_EDIT_TEXT,
			true,
			AnalyticsDictionary::TYPE_REST,
		);

		return new EditDocumentContentResponse($this->toEditDto($result->getData()['result']));
	}

	private function toDto(DocumentContent $content): DocumentContentDto
	{
		$item = new DocumentContentDto();
		$item->id = $content->documentId;
		$item->markdown = $content->markdown;
		$item->lossless = $content->lossless;
		$item->opaqueBlocks = self::opaqueBlocksOf($content->opaqueBlocks);

		return $item;
	}

	private function toEditDto(ContentEditResult $result): DocumentContentEditDto
	{
		$warnings = new DtoCollection(ContentEditWarningDto::class);
		foreach ($result->warnings as $warning)
		{
			$dto = new ContentEditWarningDto();
			$dto->editIndex = $warning->editIndex;
			$dto->code = $warning->code;
			if ($warning->message !== null)
			{
				$dto->message = $warning->message;
			}
			$warnings->add($dto);
		}

		$item = new DocumentContentEditDto();
		$item->id = $result->documentId;
		$item->changed = $result->changed;
		$item->markdown = $result->markdown;
		$item->lossless = $result->lossless;
		$item->opaqueBlocks = self::opaqueBlocksOf($result->opaqueBlocks);
		$item->warnings = $warnings;

		return $item;
	}

	/**
	 * @param list<OpaqueBlockExcerpt> $excerpts
	 */
	private static function opaqueBlocksOf(array $excerpts): DtoCollection
	{
		$blocks = new DtoCollection(OpaqueBlockDto::class);
		foreach ($excerpts as $block)
		{
			$dto = new OpaqueBlockDto();
			$dto->index = $block->index;
			$dto->nodeType = $block->nodeType;
			$dto->excerpt = $block->excerpt;
			$dto->reasons = $block->reasons;
			$blocks->add($dto);
		}

		return $blocks;
	}
}
