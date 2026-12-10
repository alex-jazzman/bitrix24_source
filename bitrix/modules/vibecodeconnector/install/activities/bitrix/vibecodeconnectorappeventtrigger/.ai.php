<?php

declare(strict_types=1);

use Bitrix\Bizproc\FieldType;
use Bitrix\Bizproc\Integration\AiAssistant\ActivityAiPropertyConverter;
use Bitrix\Bizproc\Integration\AiAssistant\Interface\IBPActivityAiDescription;
use Bitrix\Bizproc\Internal\Entity\Activity\Setting;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingCollection;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingOption;
use Bitrix\Bizproc\Internal\Entity\Activity\SettingOptionCollection;
use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Main\Loader;
use Bitrix\Vibecodeconnector\Public\Provider\CatalogProvider;

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

class CBPAiVibecodeconnectorAppEventTrigger implements IBPActivityAiDescription
{
	public function getAiDescribedSettings(array $documentType): SettingCollection
	{
		$appOptions = new SettingOptionCollection();
		if (Loader::includeModule('vibecodeconnector'))
		{
			$userId = (int)CurrentUser::get()->getId();
			$options = (new CatalogProvider())->getAiAppOptions($userId);
			foreach ($options as $option)
			{
				$appOptions->add(new SettingOption(id: $option['id'], name: $option['name']));
			}
		}

		return (new SettingCollection())
			->add(new Setting(
				name: 'AppId',
				description: 'Identifier of the Vibecode solution whose events start the process. Only the solutions'
					. ' listed in the options are available to the author of the template.',
				type: ActivityAiPropertyConverter::settingTypeOf(FieldType::INT),
				required: true,
				options: $appOptions,
			))
			->add(new Setting(
				name: 'JsonSchema',
				description: 'JSON Schema of the data the solution sends with the event, as JSON text. Only the'
					. ' keywords type, properties, required, items, enum, title and description are allowed. An event'
					. ' whose data does not match the schema does not start the process. The data is published as'
					. ' Data, and the fields of an object at the root of the data are published by their paths.',
				type: ActivityAiPropertyConverter::settingTypeOf(FieldType::TEXT),
				required: true,
			))
		;
	}
}
