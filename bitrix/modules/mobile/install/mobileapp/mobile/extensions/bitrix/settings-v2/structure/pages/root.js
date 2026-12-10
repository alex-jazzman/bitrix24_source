/**
 * @module settings-v2/structure/pages/root
 */
jn.define('settings-v2/structure/pages/root', (require, exports, module) => {
	const { Icon } = require('assets/icons');
	const { Loc } = require('loc/ai');
	const { Type } = require('type');
	const { copyToClipboard } = require('utils/copy');
	const { FeedbackRouterOpener } = require('layout/ui/feedback-router/opener');
	const { checkFeatureFlag, FeatureFlagType } = require('feature-flag');
	const { Feature } = require('feature');
	const { VoicePreference } = require('bitrix-gpt/voice-preference');
	const { DiagnosticLog } = require('diagnostic-log');

	const { SettingsPageId } = require('settings-v2/const');
	const { NativeSettingController } = require('settings-v2/controller/native');
	const { BitrixGptVoiceSettingController } = require('settings-v2/controller/bitrix-gpt-voice');
	const {
		createLink,
		createSection,
		createLinkButton,
		createLocSelector,
		createToggle,
	} = require('settings-v2/structure/helpers/item-create-helper');
	const { preloadAssets } = require('settings-v2/services/assets-preload');

	const resolveEulaPage = () => {
		const lang = env?.region ?? Application.getLang();

		return lang && ['ru', 'kz', 'by'].includes(lang)
			? 'https://www.1c-bitrix.ru/download/files/law/eula-desktop.pdf'
			: 'https://bitrix24.com/eula/mobile-app.php';
	};

	/**
	 * @returns {NativeSettingController}
	 */
	const createLocController = () => {
		return new NativeSettingController({
			settingId: 'app_language',
			fallbackValue: 'ru',
			onChangeAlertTitle: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_LOC_ALERT_TITLE'),
			onChangeAlertDescription: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_ALERT_DESCRIPTION'),
			onChangeAlertOkButton: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_LOC_ALERT_OK_BUTTON'),
		});
	};

	const isAndroid = Application.getPlatform() === 'android';

	const requestSettingsData = async ({ onSettingsDataChange } = {}) => {
		preloadAssets();
		FeedbackRouterOpener.prefetch();
		const knownDiagnosticLogAvailable = DiagnosticLog.getKnownAvailability();
		const diagnosticLogAnswer = Type.isBoolean(knownDiagnosticLogAvailable) ? null : DiagnosticLog.isAvailable();
		const [devMenuEnabled, voiceWidgetAvailable] = await Promise.all([
			checkFeatureFlag(FeatureFlagType.DEVELOPER_MENU),
			VoicePreference.isAvailable(),
		]);
		const settingsData = {
			devMenuEnabled,
			voiceWidgetAvailable,
			diagnosticLogAvailable: knownDiagnosticLogAvailable === true,
		};

		if (diagnosticLogAnswer)
		{
			void diagnosticLogAnswer
				.then((diagnosticLogAvailable) => {
					if (
						diagnosticLogAvailable === settingsData.diagnosticLogAvailable
						|| !Type.isFunction(onSettingsDataChange)
					)
					{
						return null;
					}

					return onSettingsDataChange({ ...settingsData, diagnosticLogAvailable });
				})
				.catch(() => {})
			;
		}

		return settingsData;
	};

	// Built anew for every settings data: the page filters section items in place,
	// and the link must come back when a late answer turns the journal on.
	const prepareAdditionalSettingsItems = () => [
		createLinkButton({
			id: 'license',
			title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_LICENSE'),
			onClick: () => PageManager.openPage({
				url: resolveEulaPage(),
			}),
			icon: Icon.CHEVRON_TO_THE_RIGHT,
		}),
		createLinkButton({
			id: 'feedback',
			title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_FEEDBACK'),
			icon: Icon.CHEVRON_TO_THE_RIGHT,
			onClick: () => {
				void FeedbackRouterOpener.open({
					formTitle: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_FEEDBACK'),
					senderPage: 'settings_v2',
				});
			},
			prefilter: () => env.modulesData?.mobile?.isGuest !== true,
		}),
		createLink({
			id: 'debug',
			prefilter: () => isAndroid,
			title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_DEBUG'),
			nextPage: SettingsPageId.DEBUG,
		}),
		createLink({
			id: 'diagnostic-log',
			title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_DIAGNOSTIC_LOG'),
			nextPage: SettingsPageId.DIAGNOSTIC_LOG,
			prefilter: (settingsData) => settingsData.diagnosticLogAvailable === true,
		}),
		createLinkButton({
			id: 'app-version',
			title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_APP_VERSION'),
			icon: Icon.COPY,
			subtitle: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_APP_VERSION_SUBTITLE', {
				'#APP_VERSION#': Application.getAppVersion(),
				'#API_VERSION#': String(Application.getApiVersion()),
			}),
			onClick: () => {
				void copyToClipboard(
					Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_APP_VERSION_SUBTITLE', {
						'#APP_VERSION#': Application.getAppVersion(),
						'#API_VERSION#': String(Application.getApiVersion()),
					}),
				);
			},
		}),
		createLink({
			id: 'developer',
			title: 'Developer',
			nextPage: SettingsPageId.DEVELOPER,
			prefilter: (settingsData) => settingsData.devMenuEnabled && Application.isBeta(),
		}),
	];

	/** @type {SettingPage} */
	const RootPage = {
		id: SettingsPageId.ROOT,
		title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_TITLE'),
		requestSettingsData,
		items: [
			createSection({
				id: 'application-settings',
				items: [
					createLink({
						id: 'messenger',
						title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_MESSENGER'),
						icon: Icon.MESSAGE,
						nextPage: SettingsPageId.MESSENGER,
					}),
					createLink({
						id: 'theme',
						title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_THEME'),
						icon: Icon.THEME,
						nextPage: SettingsPageId.THEME,
					}),
					createLink({
						id: 'sync',
						title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_SYNC'),
						icon: Icon.REFRESH,
						nextPage: SettingsPageId.SYNC,
						prefilter: () => env.modulesData?.mobile?.isGuest !== true,
					}),
					createLink({
						id: 'memory',
						title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_MEMORY'),
						icon: Icon.STORAGE,
						nextPage: SettingsPageId.MEMORY,
						prefilter: Feature.isNativeSettingsCacheApiSupported,
					}),
					createLink({
						id: 'video-quality',
						title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_VIDEO_QUALITY'),
						icon: Icon.RECORD_VIDEO,
						nextPage: SettingsPageId.VIDEO_QUALITY,
						prefilter: () => isAndroid,
					}),
					createToggle({
						id: 'bitrix-gpt-voice',
						title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_BITRIX_GPT_VOICE_MSGVER_1'),
						icon: Icon.BITRIX_GPT,
						controller: new BitrixGptVoiceSettingController(),
						prefilter: (settingsData) => settingsData.voiceWidgetAvailable === true,
					}),
					createLocSelector({
						id: 'loc',
						title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_LOC'),
						icon: Icon.EARTH,
						controller: createLocController(),
						divider: false,
					}),
				],
			}),
			createSection({
				id: 'additionally-settings',
				title: Loc.getMessage('SETTINGS_V2_STRUCTURE_ROOT_ADDITIONAL_SETTINGS'),
				items: [],
				prepareItems: prepareAdditionalSettingsItems,
			}),
		],
	};

	module.exports = {
		RootPage,
	};
});
