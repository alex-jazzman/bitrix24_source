/**
 * @module im/messenger/controller/dialog/lib/onboarding
 */
jn.define('im/messenger/controller/dialog/lib/onboarding', (require, exports, module) => {
	const { ActionBase } = require('onboarding/action');
	const { BadgeCode, Preset } = require('onboarding/const');
	const { Case } = require('onboarding/case');
	const { Loc } = require('loc');
	const { CaseHistory, OnboardingBase } = require('onboarding');

	const { CaseName } = require('im/messenger/controller/dialog/lib/onboarding/src/const');
	const { Condition } = require('im/messenger/controller/dialog/lib/onboarding/src/condition');

	// the history keeps no state of its own - every answer is read from Tourist - so one is enough, the
	// same way the mechanism makes one per batch
	const caseHistory = new CaseHistory();

	class Onboarding extends OnboardingBase
	{
		static getCases()
		{
			return [
				new Case({
					id: CaseName.ON_ONE_TO_ONE_CHAT_VIEW,
					presets: [Preset.MESSENGER],
					activeTab: BadgeCode.ANY,
					conditions: [
						Condition.isAttachmentButtonEnabled(),
						Condition.isOnboardingInChatSupported(),
						Condition.isDirectChat(),
						Condition.not(Condition.isChatWithBot()),
						Condition.hasMessagesAtLeast(10),
					],
					action: (ctx, onComplete) => ActionBase.showHint({
						title: Loc.getMessage('M_ONBOARDING_CREATE_MEETINGS_FROM_CLIP_TITLE'),
						description: Loc.getMessage('M_ONBOARDING_CREATE_MEETINGS_FROM_CLIP_DESCRIPTION'),
						delay: 300,
						targetRef: 'attachButton',
						spotlightParams: {
							pointerMargin: 10,
						},
						onComplete,
					}),
				}),
				new Case({
					id: CaseName.ON_GROUP_CHAT_VIEW,
					presets: [Preset.MESSENGER],
					activeTab: BadgeCode.ANY,
					conditions: [
						Condition.isAttachmentButtonEnabled(),
						Condition.isOnboardingInChatSupported(),
						Condition.isGroupChat(),
						Condition.canCreateVote(),
						Condition.hasParticipantsMoreThan(3),
						Condition.hasMessagesAtLeast(10),
					],
					action: (ctx, onComplete) => ActionBase.showHint({
						title: Loc.getMessage('M_ONBOARDING_CREATE_VOTE_FROM_CLIP_TITLE'),
						description: Loc.getMessage('M_ONBOARDING_CREATE_VOTE_FROM_CLIP_DESCRIPTION'),
						delay: 300,
						targetRef: 'attachButton',
						spotlightParams: {
							pointerMargin: 10,
						},
						onComplete,
					}),
				}),
				new Case({
					id: CaseName.ON_FILES_APPEARS_IN_CHAT,
					presets: [Preset.MESSENGER],
					activeTab: BadgeCode.ANY,
					conditions: [
						Condition.isOnboardingInChatSupported(),
						Condition.any([
							Condition.isDirectChat(),
							Condition.isGroupChat(),
							Condition.isChannel(),
						]),
						Condition.not(Condition.isChatWithBot()),
						Condition.hasFilesAtLeast(4),
					],
					action: (ctx, onComplete) => ActionBase.showHint({
						title: Loc.getMessage('M_ONBOARDING_CHAT_SEARCH_TITLE'),
						description: Loc.getMessage('M_ONBOARDING_CHAT_SEARCH_DESCRIPTION'),
						targetRef: 'titlePanel',
						delay: 300,
						onComplete,
					}),
				}),
				new Case({
					id: CaseName.ON_CHECK_IN_ATTACH_VIEW,
					presets: [Preset.MESSENGER],
					activeTab: BadgeCode.ANY,
					conditions: [
						Condition.isAttachmentButtonEnabled(),
						Condition.isOnboardingInChatSupported(),
						Condition.hasCheckInHistory(),
						// one verdict decides the item and the hint - the chat with a bot included, so the
						// explicit rule the neighbours above keep is not repeated here
						Condition.canAttachCheckIn(),
						// the check-in gives way at the paperclip: the two older hints aim at the same icon,
						// and the newcomer waits until a rival either shows or stops fitting this chat.
						// Stands last on purpose - the rivals are asked only after the cheap local checks
						// above have agreed, and one of them costs a request of its own.
						Condition.noneOfCasesCanShow(
							[CaseName.ON_ONE_TO_ONE_CHAT_VIEW, CaseName.ON_GROUP_CHAT_VIEW],
							() => Onboarding.getCases(),
							(caseId) => caseHistory.isAlreadyShown(caseId),
						),
					],
					action: (ctx, onComplete) => ActionBase.showHint({
						title: Loc.getMessage('M_ONBOARDING_CHECK_IN_FROM_CHAT_TITLE'),
						description: Loc.getMessage('M_ONBOARDING_CHECK_IN_FROM_CHAT_DESCRIPTION'),
						buttonText: Loc.getMessage('M_ONBOARDING_CHECK_IN_FROM_CHAT_BUTTON'),
						// the hint of this case is told apart from the shared default of the others
						testId: 'im-aha-moment-check-in-attach',
						delay: 300,
						targetRef: 'attachButton',
						spotlightParams: {
							pointerMargin: 10,
						},
						onComplete,
					}),
				}),
			];
		}
	}

	module.exports = {
		CaseName,
		Onboarding,
	};
});
