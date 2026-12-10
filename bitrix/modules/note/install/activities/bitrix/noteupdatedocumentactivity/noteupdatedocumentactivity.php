<?php

declare(strict_types=1);

use Bitrix\Bizproc\Activity\BaseActivity;
use Bitrix\Bizproc\Activity\Mixins\TargetDocumentResolverTrait;
use Bitrix\Bizproc\FieldType;
use Bitrix\Main\ErrorCollection;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Result;
use Bitrix\Note\Internal\Integration\Bizproc\Document\NoteDocument;
use Bitrix\Note\Internal\Service\License\LicenseService;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

// Declaring the class on a kernel without its parent, trait or interface is a fatal error nothing can
// catch, so the file declares nothing there. The description names the same supports and keeps the
// node out of the catalog, so the runtime has no reason to ask for this class.
if (
	!class_exists(BaseActivity::class)
	|| !trait_exists(TargetDocumentResolverTrait::class)
)
{
	return;
}

Loc::loadMessages(__FILE__);

class CBPNoteUpdateDocumentActivity extends BaseActivity implements IBPConfigurableActivity
{
	use TargetDocumentResolverTrait;

	private const PARAM_FIELD_VALUE = 'FieldValue';
	private const PARAM_MODIFIED_BY = 'ModifiedBy';
	private const RETURN_ERROR_MESSAGE = 'ErrorMessage';

	protected static $requiredModules = ['note'];

	public function __construct($name)
	{
		parent::__construct($name);

		$this->arProperties = [
			'Title' => '',
			self::PARAM_FIELD_VALUE => [],
			self::PARAM_MODIFIED_BY => null,
			self::RETURN_ERROR_MESSAGE => null,
		];
		$this->setPropertiesTypes([
			self::RETURN_ERROR_MESSAGE => ['Type' => FieldType::STRING],
		]);
	}

	protected static function getFileName(): string
	{
		return __FILE__;
	}

	protected function reInitialize()
	{
		parent::reInitialize();
		$this->setProperty(self::RETURN_ERROR_MESSAGE, null);
	}

	protected function internalExecute(): ErrorCollection
	{
		if ((new LicenseService())->isAccessBlocked())
		{
			return new ErrorCollection();
		}

		$fieldValue = $this->{self::PARAM_FIELD_VALUE};
		if (!is_array($fieldValue) || $fieldValue === [])
		{
			return new ErrorCollection();
		}

		$documentId = $this->resolveTargetDocumentId();
		// is_numeric before the cast, unlike the neighbours: a bare cast reads a word as 0, a list and a
		// truth as 1, and '12abc' as 12 - each of them a document somebody really has. A fraction is a
		// number and passes: '12.9' names document 12, which is the reading this branch settled on.
		$id = is_numeric($documentId[2] ?? null) ? (int)$documentId[2] : 0;
		if (($documentId[0] ?? null) !== NoteDocument::MODULE_ID || $id <= 0)
		{
			return $this->report(Loc::getMessage('NOTE_UPDATE_DOCUMENT_ACTIVITY_ERROR_NOT_SUITABLE') ?? '');
		}

		// Rebuilt from the number that was checked: the service splits the triple again and the layer under
		// it reads the identifier a second time, and two readings of one value diverged before.
		$documentId = NoteDocument::complexDocumentId($id);
		$documentType = $this->resolveTargetDocumentType($documentId);
		$documentService = $this->workflow->GetService('DocumentService');

		try
		{
			$fields = $this->prepareFieldsValues($documentId, $documentType, $fieldValue);
			if ($fields === [])
			{
				return new ErrorCollection();
			}

			if ($this->workflow->isDebug())
			{
				$this->writeDebugInfo($this->getDebugInfo($fields));
			}

			$result = $documentService->UpdateDocument($documentId, $fields, $this->{self::PARAM_MODIFIED_BY});
		}
		catch (\Throwable)
		{
			return $this->report(Loc::getMessage('NOTE_UPDATE_DOCUMENT_ACTIVITY_ERROR_UNEXPECTED') ?? '');
		}

		if ($result instanceof Result && !$result->isSuccess())
		{
			return $this->reportRefusal($result);
		}

		return new ErrorCollection();
	}

	public static function getPropertiesMap(array $documentType, array $context = []): array
	{
		return [
			self::PARAM_FIELD_VALUE => [
				'Name' => Loc::getMessage('NOTE_UPDATE_DOCUMENT_ACTIVITY_FIELDS') ?? '',
				'ShowFieldLabel' => false,
				'FieldName' => self::PARAM_FIELD_VALUE,
				'Type' => FieldType::CUSTOM,
				'CustomType' => 'noteDocumentFields',
				'Required' => false,
				'AllowSelection' => true,
				'Options' => [
					'documentType' => NoteDocument::complexDocumentType(),
					'fields' => self::editableDocumentFields(),
					'addFieldCaption' => Loc::getMessage('NOTE_UPDATE_DOCUMENT_ACTIVITY_ADD_FIELD') ?? '',
				],
			],
			self::PARAM_MODIFIED_BY => [
				'Name' => Loc::getMessage('NOTE_UPDATE_DOCUMENT_ACTIVITY_MODIFIED_BY') ?? '',
				'FieldName' => self::PARAM_MODIFIED_BY,
				'Type' => FieldType::USER,
				'AllowSelection' => true,
			],
		];
	}

	private function prepareFieldsValues(array $documentId, array $documentType, array $fields): array
	{
		$prepared = [];
		$documentService = $this->workflow->GetService('DocumentService');
		$documentFields = $documentService->GetDocumentFields($documentType);
		$aliases = \CBPDocument::getDocumentFieldsAliasesMap($documentFields);

		foreach ($fields as $key => $value)
		{
			$key = !isset($documentFields[$key]) && isset($aliases[$key]) ? $aliases[$key] : $key;
			$property = $documentFields[$key] ?? null;
			if ($property && $value)
			{
				$fieldType = $documentService->getFieldTypeObject($documentType, $property);
				if ($fieldType)
				{
					$fieldType->setDocumentId($documentId);
					$fieldType->setValue($value);
					$value = $fieldType->externalizeValue(FieldType::VALUE_CONTEXT_DOCUMENT, $fieldType->getValue());
				}
			}

			$prepared[$key] = $value ?? '';
		}

		return $prepared;
	}

	private function reportRefusal(Result $result): ErrorCollection
	{
		$reason = (string)($result->getData()['errorMessage'] ?? '');
		$reason = $reason === '' ? implode(', ', $result->getErrorMessages()) : $reason;
		$data = $result->getData();
		$applied = array_unique(array_map(
			static fn($field): string => NoteDocument::fieldName((string)$field),
			(array)($data['appliedFields'] ?? []),
		));
		$message = $reason;
		if ($applied !== [])
		{
			$message .= ' ' . (Loc::getMessage('NOTE_UPDATE_DOCUMENT_ACTIVITY_ERROR_APPLIED', [
				'#FIELDS#' => implode(', ', $applied),
			]) ?? '');
		}

		$failedField = $data['failedField'] ?? null;
		if (is_string($failedField) && $failedField !== '')
		{
			$message .= ' ' . (Loc::getMessage('NOTE_UPDATE_DOCUMENT_ACTIVITY_ERROR_STOPPED_AT', [
				'#FIELD#' => NoteDocument::fieldName($failedField),
			]) ?? '');
		}

		$this->setProperty(self::RETURN_ERROR_MESSAGE, $reason);
		$this->logError($message);

		return new ErrorCollection();
	}

	private function report(string $message): ErrorCollection
	{
		$this->setProperty(self::RETURN_ERROR_MESSAGE, $message);
		$this->logError($message);

		return new ErrorCollection();
	}

	private static function editableDocumentFields(): array
	{
		return array_filter(
			NoteDocument::getDocumentFields(NoteDocument::ENTITY_TYPE),
			static fn(array $field): bool => (bool)($field['Editable'] ?? false),
		);
	}
}
