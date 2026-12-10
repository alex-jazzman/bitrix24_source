/* eslint-disable */
this.BX = this.BX || {};
this.BX.Messenger = this.BX.Messenger || {};
this.BX.Messenger.v2 = this.BX.Messenger.v2 || {};
this.BX.Messenger.v2.Component = this.BX.Messenger.v2.Component || {};
(function (exports, main_core, im_v2_application_core, im_v2_component_elements_button, im_v2_component_message_base, im_v2_component_message_default, im_v2_component_message_elements, im_v2_lib_parser, im_v2_lib_utils) {
	'use strict';

	const Await = Object.freeze({
		// initiated by company
		inviteCompany: 'inviteCompany',
		inviteCompanyWithInitiator: 'inviteCompanyWithInitiator',
		inviteEmployeeSes: 'inviteEmployeeSes',
		inviteEmployeeSesWithInitiator: 'inviteEmployeeSesWithInitiator',
		inviteEmployeeGosKey: 'inviteEmployeeGosKey',
		inviteEmployeeGosKeyV2: 'inviteEmployeeGosKeyV2',
		inviteEmployeeGosKeyWithInitiator: 'inviteEmployeeGosKeyWithInitiator',
		inviteReviewer: 'inviteReviewer',
		inviteReviewerWithInitiator: 'inviteReviewerWithInitiator',
		inviteEditor: 'inviteEditor',
		inviteEditorWithInitiator: 'inviteEditorWithInitiator',
		inviteB2bDocumentSigning: 'inviteB2bDocumentSigning',
		// initiated by employee
		byEmployeeInviteCompany: 'byEmployeeInviteCompany',
		byEmployeeInviteReviewer: 'byEmployeeInviteReviewer',
		byEmployeeInviteEmployee: 'byEmployeeInviteEmployee',
		byEmployeeSignedByEmployee: 'byEmployeeSignedByEmployee',
		byEmployeeReceivedByCompany: 'byEmployeeReceivedByCompany',
		byEmployeeInviteReview: 'byEmployeeInviteReview',
		byEmployeeProcessingTaskFailed: 'byEmployeeProcessingTaskFailed',
		// KEDO annulment (STAGE-01): the annulment mark is cleared, signing is valid again
		annulmentCanceledToEmployee: 'annulmentCanceledToEmployee',
		annulmentCanceledToInitiator: 'annulmentCanceledToInitiator'
	});
	const Success = Object.freeze({
		// initiated by company
		doneCompany: 'doneCompany',
		doneEmployee: 'doneEmployee',
		doneEmployeeGosKey: 'doneEmployeeGosKey',
		doneFromAssignee: 'doneFromAssignee',
		doneFromEditor: 'doneFromEditor',
		doneFromReviewer: 'doneFromReviewer',
		doneEmployeeReceivedByCompany: 'doneEmployeeReceivedByCompany',
		// initiated by employee
		byEmployeeDoneEmployee: 'byEmployeeDoneEmployee',
		byEmployeeDoneEmployeeM: 'byEmployeeDoneEmployeeM',
		byEmployeeDoneEmployeeF: 'byEmployeeDoneEmployeeF',
		byEmployeeDoneCompany: 'byEmployeeDoneCompany',
		byEmployeeAcceptedEmployee: 'byEmployeeAcceptedEmployee',
		byEmployeeApprovedEmployee: 'byEmployeeApprovedEmployee',
		doneB2bDocumentSigning: 'doneB2bDocumentSigning'
	});
	const Failure = Object.freeze({
		// initiated by company
		refusedCompanyV2: 'refusedCompanyV2',
		refusedCompanyV2M: 'refusedCompanyV2M',
		refusedCompanyV2F: 'refusedCompanyV2F',
		employeeStoppedToCompanyV2: 'employeeStoppedToCompanyV2',
		employeeStoppedToCompanyV2M: 'employeeStoppedToCompanyV2M',
		employeeStoppedToCompanyV2F: 'employeeStoppedToCompanyV2F',
		documentExpiredToCompany: 'documentExpiredToCompany',
		documentStoppedToInitiator: 'documentStoppedToInitiator',
		documentStoppedToInitiatorM: 'documentStoppedToInitiatorM',
		documentStoppedToInitiatorF: 'documentStoppedToInitiatorF',
		documentStoppedToAssignee: 'documentStoppedToAssignee',
		documentStoppedToAssigneeM: 'documentStoppedToAssigneeM',
		documentStoppedToAssigneeF: 'documentStoppedToAssigneeF',
		documentStoppedToReviewer: 'documentStoppedToReviewer',
		documentStoppedToReviewerM: 'documentStoppedToReviewerM',
		documentStoppedToReviewerF: 'documentStoppedToReviewerF',
		documentStoppedToEditor: 'documentStoppedToEditor',
		documentStoppedToEditorM: 'documentStoppedToEditorM',
		documentStoppedToEditorF: 'documentStoppedToEditorF',
		refusedCompany: 'refusedCompany',
		employeeStoppedToCompany: 'employeeStoppedToCompany',
		documentStopped: 'documentStopped',
		documentCancelled: 'documentCancelled',
		stoppedToEmployee: 'stoppedToEmployee',
		stoppedToEmployeeM: 'stoppedToEmployeeM',
		stoppedToEmployeeF: 'stoppedToEmployeeF',
		signingError: 'signingError',
		repeatSigning: 'repeatSigning',
		documentPreparationFailed: 'documentPreparationFailed',
		// KEDO annulment (STAGE-01)
		documentAnnulledToEmployee: 'documentAnnulledToEmployee',
		documentAnnulledToInitiator: 'documentAnnulledToInitiator',
		// initiated by employee
		byEmployeeStoppedToEmployee: 'byEmployeeStoppedToEmployee',
		byEmployeeStoppedToEmployeeM: 'byEmployeeStoppedToEmployeeM',
		byEmployeeStoppedToEmployeeF: 'byEmployeeStoppedToEmployeeF',
		byEmployeeExpiredToEmployee: 'byEmployeeExpiredToEmployee',
		byEmployeeCancelledEmployee: 'byEmployeeCancelledEmployee'
	});

	const metaData = {
		[Await.inviteCompany]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_COMPANY_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_COMPANY_DESCRIPTION_MSGVER_1'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_COMPANY_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Await.inviteCompanyWithInitiator]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_COMPANY_TITLE_INITIATOR'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_COMPANY_DESCRIPTION_INITIATOR'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_COMPANY_BUTTON_TEXT_INITIATOR'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Await.inviteEmployeeSes]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EMPLOYEE_SES_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EMPLOYEE_SES_DESCRIPTION_MSGVER_2'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EMPLOYEE_SES_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Await.inviteEmployeeSesWithInitiator]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EMPLOYEE_SES_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EMPLOYEE_SES_DESCRIPTION_INITIATOR_MSGVER_1'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EMPLOYEE_SES_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Await.inviteEmployeeGosKey]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EMPLOYEE_GOS_KEY_TITLE_MSGVER_1'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EMPLOYEE_GOS_KEY_DESCRIPTION_MSGVER_1'),
			button: null
		},
		[Await.inviteEmployeeGosKeyV2]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EMPLOYEE_GOS_KEY_TITLE_MSGVER_1'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EMPLOYEE_GOS_KEY_V2_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EMPLOYEE_GOS_KEY_V2_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.PrimaryBorder
			}
		},
		[Await.inviteEmployeeGosKeyWithInitiator]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EMPLOYEE_GOS_KEY_TITLE_MSGVER_1'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EMPLOYEE_GOS_KEY_V2_INITIATOR_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EMPLOYEE_GOS_KEY_V2_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.PrimaryBorder
			}
		},
		[Await.inviteReviewer]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_REVIEWER_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_REVIEWER_DESCRIPTION_MSGVER_1'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_REVIEWER_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Await.inviteReviewerWithInitiator]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_REVIEWER_TITLE_INITIATOR'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_REVIEWER_DESCRIPTION_INITIATOR'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_REVIEWER_BUTTON_TEXT_INITIATOR'),
				callback: ({
					initiator,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Await.inviteEditor]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EDITOR_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EDITOR_DESCRIPTION_MSGVER_1'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EDITOR_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Await.inviteEditorWithInitiator]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EDITOR_TITLE_INITIATOR'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EDITOR_DESCRIPTION_INITIATOR'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_EDITOR_BUTTON_TEXT_INITIATOR'),
				callback: ({
					initiator,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Await.byEmployeeInviteCompany]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_INVITE_COMPANY_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_INVITE_COMPANY_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_INVITE_COMPANY_BUTTON_TEXT'),
				callback: ({
					initiator,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Await.byEmployeeInviteReviewer]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_INVITE_REVIEWER_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_INVITE_REVIEWER_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_INVITE_REVIEWER_BUTTON_TEXT'),
				callback: ({
					initiator,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Await.byEmployeeInviteEmployee]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_INVITE_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_INVITE_EMPLOYEE_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_INVITE_EMPLOYEE_BUTTON_TEXT'),
				callback: ({
					initiator,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Await.byEmployeeSignedByEmployee]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_SIGNED_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_SIGNED_EMPLOYEE_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_SIGNED_EMPLOYEE_BUTTON_TEXT'),
				callback: ({
					initiator,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.PrimaryBorder
			}
		},
		[Await.byEmployeeReceivedByCompany]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_RECEIVED_BY_COMPANY_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_RECEIVED_BY_COMPANY_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_RECEIVED_BY_COMPANY_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.PrimaryBorder
			}
		},
		[Await.inviteB2bDocumentSigning]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_B2B_DOCUMENT_SIGNING_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_INVITE_B2B_DOCUMENT_SIGNING_DESCRIPTION'),
			button: null
		},
		[Await.annulmentCanceledToEmployee]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_ANNULMENT_CANCELED_TO_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_ANNULMENT_CANCELED_TO_EMPLOYEE_DESCRIPTION')
		},
		[Await.annulmentCanceledToInitiator]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_ANNULMENT_CANCELED_TO_INITIATOR_TITLE'),
			description: annulledCount => main_core.Loc.getMessagePlural('IM_MESSAGE_SIGN_ANNULMENT_CANCELED_TO_INITIATOR_DESCRIPTION', annulledCount, {
				'#COUNT#': annulledCount
			}),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_ANNULMENT_CANCELED_TO_INITIATOR_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Success.doneCompany]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_COMPANY_TITLE_MSGVER_1'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_COMPANY_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_COMPANY_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, false);
				},
				color: im_v2_component_elements_button.ButtonColor.PrimaryBorder
			}
		},
		[Success.doneEmployee]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_EMPLOYEE_DESCRIPTION_MSGVER_1'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_EMPLOYEE_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.PrimaryBorder
			}
		},
		[Success.doneEmployeeGosKey]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_EMPLOYEE_GOS_KEY_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_EMPLOYEE_GOS_KEY_DESCRIPTION_MSGVER_1'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_EMPLOYEE_GOS_KEY_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.PrimaryBorder
			}
		},
		[Success.doneFromAssignee]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_FROM_ASSIGNEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_FROM_ASSIGNEE_DESCRIPTION'),
			button: null
		},
		[Success.doneFromEditor]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_FROM_EDITOR_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_FROM_EDITOR_DESCRIPTION'),
			button: null
		},
		[Success.doneFromReviewer]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_FROM_REVIEWER_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_FROM_REVIEWER_DESCRIPTION_MSGVER_1'),
			button: null
		},
		[Success.doneEmployeeReceivedByCompany]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_EMPLOYEE_RECEIVED_BY_COMPANY_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_EMPLOYEE_RECEIVED_BY_COMPANY_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_EMPLOYEE_RECEIVED_BY_COMPANY_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.PrimaryBorder
			}
		},
		[Success.doneB2bDocumentSigning]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_B2B_DOCUMENT_SIGNING_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DONE_B2B_DOCUMENT_SIGNING_DESCRIPTION'),
			button: null
		},
		[Success.byEmployeeDoneEmployee]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_DONE_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_DONE_EMPLOYEE_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_DONE_EMPLOYEE_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.PrimaryBorder
			}
		},
		[Success.byEmployeeDoneEmployeeM]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_DONE_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_DONE_EMPLOYEE_DESCRIPTIONM'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_DONE_EMPLOYEE_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.PrimaryBorder
			}
		},
		[Success.byEmployeeDoneEmployeeF]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_DONE_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_DONE_EMPLOYEE_DESCRIPTIONF'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_DONE_EMPLOYEE_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.PrimaryBorder
			}
		},
		[Success.byEmployeeDoneCompany]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_DONE_COMPANY_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_DONE_COMPANY_DESCRIPTION')
		},
		[Failure.refusedCompanyV2]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_REFUSED_COMPANY_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_REFUSED_COMPANY_DESCRIPTION_MSGVER_1'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_REFUSED_COMPANY_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Failure.refusedCompanyV2M]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_REFUSED_COMPANY_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_REFUSED_COMPANY_DESCRIPTIONM_MSGVER_1'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_REFUSED_COMPANY_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Failure.refusedCompanyV2F]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_REFUSED_COMPANY_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_REFUSED_COMPANY_DESCRIPTIONF_MSGVER_1'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_REFUSED_COMPANY_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Failure.stoppedToEmployee]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_STOPPED_TO_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_STOPPED_TO_EMPLOYEE_TITLE_DESCRIPTION')
		},
		[Failure.stoppedToEmployeeM]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_STOPPED_TO_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_STOPPED_TO_EMPLOYEE_TITLE_DESCRIPTIONM')
		},
		[Failure.stoppedToEmployeeF]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_STOPPED_TO_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_STOPPED_TO_EMPLOYEE_TITLE_DESCRIPTIONF')
		},
		[Failure.byEmployeeExpiredToEmployee]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_EXPIRED_TO_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_EXPIRED_TO_EMPLOYEE_TITLE_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_EXPIRED_TO_EMPLOYEE_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.LightBorder
			}
		},
		[Failure.byEmployeeStoppedToEmployee]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_STOPPED_TO_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_STOPPED_TO_EMPLOYEE_TITLE_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_STOPPED_TO_EMPLOYEE_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.LightBorder
			}
		},
		[Failure.byEmployeeStoppedToEmployeeM]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_STOPPED_TO_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_STOPPED_TO_EMPLOYEE_TITLE_DESCRIPTIONM'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_STOPPED_TO_EMPLOYEE_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.LightBorder
			}
		},
		[Failure.byEmployeeStoppedToEmployeeF]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_STOPPED_TO_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_STOPPED_TO_EMPLOYEE_TITLE_DESCRIPTIONF'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_STOPPED_TO_EMPLOYEE_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.LightBorder
			}
		},
		[Failure.employeeStoppedToCompanyV2]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_EMPLOYEE_STOPPED_TO_COMPANY_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_EMPLOYEE_STOPPED_TO_COMPANY_DESCRIPTION_MSGVER_1'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_EMPLOYEE_STOPPED_TO_COMPANY_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Failure.employeeStoppedToCompanyV2M]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_EMPLOYEE_STOPPED_TO_COMPANY_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_EMPLOYEE_STOPPED_TO_COMPANY_DESCRIPTIONM_MSGVER_1'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_EMPLOYEE_STOPPED_TO_COMPANY_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Failure.employeeStoppedToCompanyV2F]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_EMPLOYEE_STOPPED_TO_COMPANY_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_EMPLOYEE_STOPPED_TO_COMPANY_DESCRIPTIONF_MSGVER_1'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_EMPLOYEE_STOPPED_TO_COMPANY_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Failure.documentStoppedToAssignee]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_ASSIGNEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_ASSIGNEE_DESCRIPTION')
		},
		[Failure.documentStoppedToAssigneeM]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_ASSIGNEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_ASSIGNEE_DESCRIPTIONM')
		},
		[Failure.documentStoppedToAssigneeF]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_ASSIGNEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_ASSIGNEE_DESCRIPTIONF')
		},
		[Failure.documentStoppedToReviewer]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_REVIEWER_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_REVIEWER_DESCRIPTION')
		},
		[Failure.documentStoppedToReviewerM]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_REVIEWER_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_REVIEWER_DESCRIPTIONM')
		},
		[Failure.documentStoppedToReviewerF]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_REVIEWER_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_REVIEWER_DESCRIPTIONF')
		},
		[Failure.documentStoppedToEditor]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_EDITOR_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_EDITOR_DESCRIPTION')
		},
		[Failure.documentStoppedToEditorM]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_EDITOR_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_EDITOR_DESCRIPTIONM')
		},
		[Failure.documentStoppedToEditorF]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_EDITOR_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TO_EDITOR_DESCRIPTIONF')
		},
		[Failure.documentStoppedToInitiator]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_DESCRIPTION_MSGVER_1'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Failure.documentStoppedToInitiatorM]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_DESCRIPTIONM_MSGVER_1'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Failure.documentStoppedToInitiatorF]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_DESCRIPTIONF_MSGVER_1'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Failure.documentExpiredToCompany]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_EXPIRED_COMPANY_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_EXPIRED_COMPANY_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_EXPIRED_COMPANY_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Failure.refusedCompany]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_REFUSED_COMPANY_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_REFUSED_COMPANY_DESCRIPTION')
		},
		[Failure.employeeStoppedToCompany]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_EMPLOYEE_STOPPED_TO_COMPANY_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_EMPLOYEE_STOPPED_TO_COMPANY_DESCRIPTION')
		},
		[Failure.documentStopped]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_STOPPED_DESCRIPTION')
		},
		[Failure.documentCancelled]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_CANCELLED_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_CANCELLED_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_CANCELLED_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Failure.documentAnnulledToEmployee]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_ANNULLED_TO_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_ANNULLED_TO_EMPLOYEE_DESCRIPTION')
		},
		[Failure.documentAnnulledToInitiator]: {
			title: annulledCount => main_core.Loc.getMessagePlural('IM_MESSAGE_SIGN_DOCUMENT_ANNULLED_TO_INITIATOR_TITLE', annulledCount),
			description: annulledCount => main_core.Loc.getMessagePlural('IM_MESSAGE_SIGN_DOCUMENT_ANNULLED_TO_INITIATOR_DESCRIPTION', annulledCount, {
				'#COUNT#': annulledCount
			}),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_ANNULLED_TO_INITIATOR_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Failure.signingError]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_SIGNING_ERROR_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_SIGNING_ERROR_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_SIGNING_ERROR_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Failure.repeatSigning]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_REPEAT_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_REPEAT_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_REPEAT_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Failure.documentPreparationFailed]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_PREPARATION_FAILED_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_PREPARATION_FAILED_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_DOCUMENT_PREPARATION_FAILED_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Success.byEmployeeAcceptedEmployee]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_ACCEPTED_EMPLOYEE_TITLE'),
			// The server sends the responsible only when there is one to name.
			description: (annulledCount, {
				user
			}) => main_core.Loc.getMessage(user?.id > 0 ? 'IM_MESSAGE_SIGN_BY_EMPLOYEE_ACCEPTED_EMPLOYEE_DESCRIPTION' : 'IM_MESSAGE_SIGN_BY_EMPLOYEE_ACCEPTED_EMPLOYEE_DESCRIPTION_WITHOUT_RESPONSIBLE'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_ACCEPTED_EMPLOYEE_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.PrimaryBorder
			}
		},
		[Success.byEmployeeApprovedEmployee]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_APPROVED_EMPLOYEE_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_APPROVED_EMPLOYEE_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_APPROVED_EMPLOYEE_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.PrimaryBorder
			}
		},
		[Failure.byEmployeeCancelledEmployee]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_CANCELLED_EMPLOYEE_TITLE'),
			description: () => main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_CANCELLED_EMPLOYEE_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_CANCELLED_EMPLOYEE_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.LightBorder
			}
		},
		[Await.byEmployeeInviteReview]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_INVITE_REVIEW_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_INVITE_REVIEW_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_INVITE_REVIEW_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.Primary
			}
		},
		[Await.byEmployeeProcessingTaskFailed]: {
			title: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_PROCESSING_TASK_FAILED_TITLE'),
			description: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_PROCESSING_TASK_FAILED_DESCRIPTION'),
			button: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_BY_EMPLOYEE_PROCESSING_TASK_FAILED_BUTTON_TEXT'),
				callback: ({
					user,
					document
				}) => {
					goToPrimaryLink(document, true);
				},
				color: im_v2_component_elements_button.ButtonColor.PrimaryBorder
			}
		}
	};
	function goToPrimaryLink(document, openInSlider = false) {
		if (document.link !== undefined) {
			if (!main_core.Browser.isMobile() && openInSlider) {
				openLinkInSlider(document.link);
			} else {
				window.open(document.link);
			}
		}
	}
	function openLinkInSlider(link) {
		if (!isSigningLink(link)) {
			return BX.Runtime.loadExtension('sign.v2.b2e.sign-link').then(() => {
				return BX.SidePanel.Instance.open(link, {
					extensions: ['sign.v2.b2e.sign-link']
				});
			});
		}
		return BX.SidePanel.Instance.open('sign:stub:sign-link', {
			width: 900,
			cacheable: false,
			allowCrossOrigin: true,
			allowCrossDomain: true,
			allowChangeHistory: false,
			newWindowUrl: link,
			copyLinkLabel: true,
			newWindowLabel: true,
			loader: '/bitrix/js/intranet/sidepanel/bindings/images/sign_mask.svg',
			label: {
				text: main_core.Loc.getMessage('IM_MESSAGE_SIGN_SIDEPANEL_BTN_SIGN'),
				bgColor: '#C48300'
			},
			contentCallback(slider) {
				return BX.Runtime.loadExtension('sign.v2.b2e.sign-link').then(exports => {
					const memberIdFromLinkToSigning = /\/sign\/link\/member\/(\d+)\//i.exec(link);
					return new exports.SignLink({
						memberId: memberIdFromLinkToSigning[1],
						slider
					}).render();
				});
			}
		});
	}
	function isSigningLink(link) {
		return /^\/sign\/link\/member\/\d+\/$/.test(link);
	}

	const PARAMS_KEY = {
		STAGE_ID: 'stageId',
		USER: 'user',
		INITIATOR: 'initiator',
		DOCUMENT: 'document',
		HELP_ARTICLE: 'helpArticle',
		USER_MESSAGE: 'userMessage',
		ANNULLED_COUNT: 'annulledCount',
		ACTION_COMPLETED: 'actionCompleted',
		REASON: 'reason'
	};

	// @vue/component
	const SignMessage = {
		name: 'SignMessage',
		components: {
			ChatButton: im_v2_component_elements_button.ChatButton,
			BaseMessage: im_v2_component_message_base.BaseMessage,
			DefaultMessage: im_v2_component_message_default.DefaultMessage,
			MessageStatus: im_v2_component_message_elements.MessageStatus
		},
		props: {
			item: {
				type: Object,
				required: true
			},
			dialogId: {
				type: String,
				required: true
			}
		},
		computed: {
			message() {
				return this.item;
			},
			ButtonSize: () => im_v2_component_elements_button.ButtonSize,
			componentParams() {
				return this.message.componentParams;
			},
			stageId() {
				return this.componentParams[PARAMS_KEY.STAGE_ID] ?? '';
			},
			user() {
				return this.componentParams[PARAMS_KEY.USER];
			},
			initiator() {
				return this.componentParams[PARAMS_KEY.INITIATOR];
			},
			document() {
				return this.componentParams[PARAMS_KEY.DOCUMENT];
			},
			helpArticle() {
				return this.componentParams[PARAMS_KEY.HELP_ARTICLE] ?? '';
			},
			userMessage() {
				return this.componentParams[PARAMS_KEY.USER_MESSAGE] ?? '';
			},
			// The text comes as a safe BB-code representation, the parser escapes HTML before parsing
			// markup. Image embedding is off on purpose: the author's link to an image would otherwise
			// load remote content into the card for every signer (a tracking pixel), while links,
			// line breaks and emoji keep working.
			formattedUserMessage() {
				return im_v2_lib_parser.Parser.decode({
					text: this.userMessage,
					showImageFromLink: false
				});
			},
			// Arrives as safe BB-code, same as the sender's own text.
			formattedReason() {
				const reason = this.componentParams[PARAMS_KEY.REASON] ?? '';
				return im_v2_lib_parser.Parser.decode({
					text: reason,
					showImageFromLink: false
				});
			},
			// Marks where the system text ends and the sender's own text begins.
			userMessageHeader() {
				return main_core.Loc.getMessage('IM_MESSAGE_SIGN_USER_MESSAGE_HEADER');
			},
			annulledCount() {
				const count = this.componentParams[PARAMS_KEY.ANNULLED_COUNT];
				return main_core.Type.isNumber(count) ? count : null;
			},
			// The server marks a card once this recipient is no longer expected to act. A card sent before
			// the feature, or by an older server, carries no mark and keeps asking for the action.
			isActionCompleted() {
				return this.componentParams[PARAMS_KEY.ACTION_COMPLETED] === true;
			},
			// A card nobody has to act on loses the accent of its button, the same way the mobile card does.
			// The muted look is a ready colour of the button, not transparency over the accent one: opacity
			// takes the contrast of the label below the WCAG AA threshold, while this colour keeps it at
			// 5.85:1 over the muted background - above the accent button of an active card at 1.99:1.
			buttonColor() {
				return this.isActionCompleted ? im_v2_component_elements_button.ButtonColor.LightBorder : this.button?.color;
			},
			signData() {
				const data = metaData[this.stageId];
				if (!data) {
					console.error('SignMessage: signData is undefined.');
				}
				return data;
			},
			title() {
				return this.resolvePhrase(this.signData?.title);
			},
			description() {
				return this.resolvePhrase(this.signData?.description);
			},
			button() {
				return this.signData?.button;
			},
			isAwaitSign() {
				return Object.values(Await).includes(this.stageId);
			},
			isSuccessSign() {
				return Object.values(Success).includes(this.stageId);
			},
			isFailureSign() {
				return Object.values(Failure).includes(this.stageId);
			},
			isSelfMessage() {
				return this.message.authorId === im_v2_application_core.Core.getUserId();
			},
			containerClasses() {
				return {
					'--self': this.isSelfMessage,
					'--await': this.isAwaitSign,
					'--success': this.isSuccessSign,
					'--failure': this.isFailureSign,
					'--completed': this.isActionCompleted
				};
			}
		},
		methods: {
			// A card whose text depends on the number of annulled signings declares the
			// phrase as a function of that number and picks the plural form itself; every
			// other card is a plain string. A message written before the number existed
			// carries none, and such an action affected a single signing.
			resolvePhrase(phrase) {
				if (main_core.Type.isFunction(phrase)) {
					return phrase(this.annulledCount ?? 1, {
						user: this.user
					}) ?? '';
				}
				return phrase ?? '';
			},
			replacePhrase(phrase) {
				let text = phrase ?? '';
				const userLink = im_v2_lib_utils.Utils.user.getProfileLink(this.user?.id);
				const initiatorLink = im_v2_lib_utils.Utils.user.getProfileLink(this.initiator?.id);
				const articleLink = `BX.Helper?.show('redirect=detail&code=${this.helpArticle}')`;
				const LINK_CLASS = 'bx-im-message-sign__link';
				const DOCUMENT_CLASS = 'bx-im-message-sign__document';
				const phrases = {
					'#DOCUMENT_NAME#': `<span class="${DOCUMENT_CLASS}">${main_core.Text.encode(this.document?.name)}</span>`,
					'#USER_LINK#': `<a href="${userLink}" class="${LINK_CLASS}">${main_core.Text.encode(this.user?.name)}</a>`,
					'#INITIATOR_LINK#': `<a href="${initiatorLink}" class="${LINK_CLASS}">${main_core.Text.encode(this.initiator?.name)}</a>`,
					'[helpdesklink]': `<a onclick="${articleLink}" class="${LINK_CLASS}">`,
					'[/helpdesklink]': '</a>',
					'#REASON#': this.formattedReason,
					'#BR#': '<br>'
				};
				Object.keys(phrases).forEach(code => {
					text = text.replaceAll(code, () => phrases[code]);
				});
				return text;
			}
		},
		template: `
		<DefaultMessage v-if="!signData" :item="item" :dialogId="dialogId" />
		<BaseMessage
			v-else
			:dialogId="dialogId"
			:item="item"
			:withContextMenu="false"
			:withReactions="false"
			:withBackground="false"
			class="bx-im-message-sign__scope"
		>
			<div
				:class="['bx-im-message-sign__container', containerClasses]"
				:data-stage-id="stageId"
				:data-action-completed="isActionCompleted"
				data-testid="im-message-sign-root"
			>
				<div class="bx-im-message-sign__image" />
				<div class="bx-im-message-sign__content">
					<div class="bx-im-message-sign__title" data-testid="im-message-sign-title">
						{{ title }}
					</div>
					<div
						class="bx-im-message-sign__description"
						data-testid="im-message-sign-description"
						v-html="replacePhrase(description)"
					/>
					<div class="bx-im-message-sign__buttons_container">
						<ChatButton
							v-if="button"
							:size="ButtonSize.L"
							isRounded
							:text="button.text"
							:color="buttonColor"
							data-testid="im-message-sign-action-btn"
							@click="button.callback({ user, document })"
						/>
					</div>
					<div
						v-if="formattedUserMessage"
						class="bx-im-message-sign__user_message"
						data-testid="im-message-sign-user-message"
					>
						<div v-if="userMessageHeader" class="bx-im-message-sign__user_message-header">
							{{ userMessageHeader }}
						</div>
						<div
							class="bx-im-message-sign__user_message-text"
							data-testid="im-message-sign-user-message-text"
							v-html="formattedUserMessage"
						/>
					</div>
				</div>
				<div class="bx-im-message-sign__status_container">
					<MessageStatus :item="message" :dialogId="dialogId" />
				</div>
			</div>
		</BaseMessage>
	`
	};

	exports.Await = Await;
	exports.Failure = Failure;
	exports.SignMessage = SignMessage;
	exports.Success = Success;

})(this.BX.Messenger.v2.Component.Message = this.BX.Messenger.v2.Component.Message || {}, BX, BX.Messenger.v2.Application, BX.Messenger.v2.Component.Elements, BX.Messenger.v2.Component.Message, BX.Messenger.v2.Component.Message, BX.Messenger.v2.Component.Message, BX.Messenger.v2.Lib, BX.Messenger.v2.Lib);
//# sourceMappingURL=sign.bundle.js.map
