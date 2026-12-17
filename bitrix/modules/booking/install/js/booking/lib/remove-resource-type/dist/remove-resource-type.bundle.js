/* eslint-disable */
this.BX = this.BX || {};
this.BX.Booking = this.BX.Booking || {};
(function (exports, main_core, ui_notificationManager, ui_notification, booking_const, booking_lib_store, booking_feature_resourceType, main_popup, ui_dialogs_messagebox, ui_vue3) {
	'use strict';

	// @vue/component
	const TargetTypeField = {
		name: 'TargetTypeField',
		props: {
			modelValue: {
				type: Number,
				default: null
			},
			excludeTypeId: {
				type: Number,
				required: true
			},
			// The removal came back with «the target type is gone»: the store has not heard of it yet,
			// so the mark is put on the field from the outside (ERR-007).
			deleted: {
				type: Boolean,
				default: false
			}
		},
		emits: ['update:modelValue'],
		data() {
			return {
				isSelectedTypeDeleted: false
			};
		},
		computed: {
			// The types are already loaded, the field only reads them: no request of its own.
			storedTypes() {
				return booking_lib_store.bookingStore.get()?.getters?.[`${booking_const.Model.ResourceTypes}/get`] ?? [];
			},
			types() {
				// The server sorts by the collation of the database, the field by the one of the
				// interface language: the orders can differ, and that is accepted in AC-060.
				const collator = new Intl.Collator(main_core.Loc.getMessage('LANGUAGE_ID') ?? undefined, {
					sensitivity: 'base'
				});
				return this.storedTypes.filter(type => Number(type.id) !== this.excludeTypeId).sort((first, second) => collator.compare(first.name, second.name));
			},
			hasTypes() {
				return this.types.length > 0;
			},
			value() {
				return this.modelValue === null ? '' : String(this.modelValue);
			},
			// Two roads lead to the same phrase: the store lost the type by a push, or the server
			// refused the transfer because the type had already gone (ERR-007).
			showDeletedError() {
				return this.isSelectedTypeDeleted || this.deleted;
			}
		},
		watch: {
			types() {
				if (this.modelValue === null || this.hasType(this.modelValue)) {
					return;
				}
				this.isSelectedTypeDeleted = true;
				this.$emit('update:modelValue', null);
			},
			modelValue(modelValue) {
				if (modelValue !== null) {
					this.isSelectedTypeDeleted = false;
				}
			}
		},
		methods: {
			loc(phrase, replacements) {
				return main_core.Loc.getMessage(phrase, replacements);
			},
			hasType(typeId) {
				return this.types.some(type => Number(type.id) === typeId);
			},
			itemTitle(type) {
				const resourcesCnt = Number(type.resourcesCnt ?? 0);
				return main_core.Loc.getMessagePlural('BRCW_TYPE_TARGET_ITEM_RESOURCES', resourcesCnt, {
					'#NAME#': type.name,
					'#COUNT#': String(resourcesCnt)
				});
			},
			onChange(event) {
				const {
					value
				} = event.target;
				this.$emit('update:modelValue', value === '' ? null : Number(value));
			}
		},
		template: `
		<div class="booking--remove-type__target" data-element="brcw-type-target-field">
			<div class="ui-ctl-label-text booking--remove-type__target-label">
				{{ loc('BRCW_TYPE_TARGET_LABEL') }}
			</div>
			<template v-if="hasTypes">
				<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100">
					<div class="ui-ctl-after ui-ctl-icon-angle"></div>
					<select
						class="ui-ctl-element"
						data-element="brcw-type-target-select"
						:value="value"
						@change="onChange"
					>
						<option value="">{{ loc('BRCW_TYPE_TARGET_EMPTY') }}</option>
						<option
							v-for="type of types"
							:key="type.id"
							:value="type.id"
						>{{ itemTitle(type) }}</option>
					</select>
				</div>
				<div
					v-if="showDeletedError"
					class="booking--remove-type__error"
					data-element="brcw-type-target-error"
				>
					{{ loc('BRCW_TYPE_TARGET_ERROR_DELETED') }}
				</div>
			</template>
			<div
				v-else
				class="booking--remove-type__no-target"
				data-element="brcw-type-target-empty"
			>
				{{ loc('BRCW_TYPE_REMOVE_NO_TARGET') }}
			</div>
		</div>
	`
	};

	// @vue/component
	const RemoveTypeDialog = {
		name: 'RemoveTypeDialog',
		components: {
			TargetTypeField
		},
		props: {
			resourceType: {
				type: Object,
				required: true
			},
			adsTypes: {
				type: Array,
				default: () => []
			},
			errorPhrase: {
				type: String,
				default: ''
			}
		},
		emits: ['confirm', 'cancel'],
		data() {
			return {
				targetTypeId: null,
				isTargetDeleted: false
			};
		},
		computed: {
			typeId() {
				return Number(this.resourceType.id);
			},
			// The only counter of a type holds its working resources: the hidden ones need no transfer
			// and give no second body to the dialog (AC-022).
			resourcesCnt() {
				return Number(this.resourceType.resourcesCnt ?? 0);
			},
			needsTarget() {
				return this.resourcesCnt > 0;
			},
			text() {
				if (!this.needsTarget) {
					return main_core.Loc.getMessage('BRCW_TYPE_REMOVE_TEXT', {
						'#NAME#': this.resourceType.name
					});
				}
				return main_core.Loc.getMessagePlural('BRCW_TYPE_REMOVE_WITH_RESOURCES_TEXT', this.resourcesCnt, {
					'#NAME#': this.resourceType.name,
					'#COUNT#': String(this.resourcesCnt)
				});
			},
			// `advertisingResourceTypes` carries no code of the type, so the card of the sphere is
			// matched by the identifier alone.
			adsWarning() {
				const adsType = this.adsTypes.find(type => {
					return Number(type.relatedResourceTypeId) === this.typeId;
				});
				if (!adsType) {
					return '';
				}
				return main_core.Loc.getMessage('BRCW_TYPE_REMOVE_ADS_WARNING', {
					'#NAME#': adsType.name
				});
			},
			canConfirm() {
				return !this.needsTarget || this.targetTypeId !== null;
			}
		},
		watch: {
			typeId() {
				this.targetTypeId = null;
			},
			targetTypeId(targetTypeId) {
				if (targetTypeId !== null) {
					this.isTargetDeleted = false;
				}
			}
		},
		methods: {
			loc(phrase, replacements) {
				return main_core.Loc.getMessage(phrase, replacements);
			},
			markTargetDeleted() {
				this.targetTypeId = null;
				this.isTargetDeleted = true;
			},
			confirm() {
				if (!this.canConfirm) {
					return;
				}
				this.$emit('confirm', this.targetTypeId);
			},
			cancel() {
				this.$emit('cancel');
			}
		},
		template: `
		<div class="booking--remove-type" data-element="brcw-type-remove-dialog">
			<div class="booking--remove-type__text" data-element="brcw-type-remove-text">
				{{ text }}
			</div>
			<div
				v-if="adsWarning !== ''"
				class="booking--remove-type__ads"
				data-element="brcw-type-remove-ads-warning"
			>
				{{ adsWarning }}
			</div>
			<TargetTypeField
				v-if="needsTarget"
				v-model="targetTypeId"
				:excludeTypeId="typeId"
				:deleted="isTargetDeleted"
			/>
			<div
				v-if="errorPhrase !== ''"
				class="booking--remove-type__error"
				data-element="brcw-type-remove-error"
			>
				{{ loc(errorPhrase) }}
			</div>
		</div>
	`
	};

	// What the server answered to the previous confirmation: the dialog redraws itself from it
	// instead of closing and opening another one over the user (ERR-005, ERR-007).

	class RemoveTypeConfirmation {
		constructor(resourceType, adsTypes) {
			this.typeId = Number(resourceType.id);
			this.answer = null;
			this.request = null;
			this.unwatchConfirm = null;
			this.container = main_core.Tag.render`<div class="booking--remove-type-body"></div>`;
			this.application = ui_vue3.BitrixVue.createApp({
				name: 'RemoveTypeDialogBody',
				components: {
					RemoveTypeDialog
				},
				props: {
					confirmHandler: {
						type: Function,
						required: true
					},
					cancelHandler: {
						type: Function,
						required: true
					}
				},
				data: () => ({
					resourceType,
					adsTypes,
					errorPhrase: ''
				}),
				template: `
					<RemoveTypeDialog
						ref="dialog"
						:resourceType="resourceType"
						:adsTypes="adsTypes"
						:errorPhrase="errorPhrase"
						@confirm="confirmHandler"
						@cancel="cancelHandler"
					/>
				`
			}, {
				confirmHandler: targetTypeId => this.#answerWith(true, targetTypeId),
				cancelHandler: () => this.#answerWith(false, null)
			});
			this.body = this.application.mount(this.container);
			this.box = this.#createBox();

			// The confirmation button is out of reach until a type for the transfer is chosen. The
			// watcher is stopped when the body is taken apart: otherwise it keeps running over a
			// reference that is no longer there.
			this.unwatchConfirm = this.body.$watch(() => this.#canConfirm(), () => this.#syncConfirmButton(), {
				immediate: true
			});
			this.box.show();
		}
		ask(resourceType, {
			errorPhrase = '',
			isTargetDeleted = false
		} = {}) {
			this.body.resourceType = resourceType;
			this.body.errorPhrase = errorPhrase;

			// The mark of the target belongs to the body of the dialog: it is put on anew after every
			// refusal, and the very next choice of a type takes it off.
			if (isTargetDeleted) {
				this.#dialog()?.markTargetDeleted();
			}

			// The server can answer with a counter of its own, and the body of the dialog is redrawn
			// from it: the transfer field comes or goes, and the title goes with it (ERR-005).
			void this.body.$nextTick(() => this.#syncTitle());

			// The request the confirmation button waits for is over: its answer is the redraw itself.
			this.#settleRequest(false);

			// The box lets a rejected request out of the waiting state, and the body of the dialog can
			// have changed since: the button gets its state back after the redraw has settled.
			void this.body.$nextTick(() => this.#syncConfirmButton());
			return new Promise(resolve => {
				this.answer = resolve;
			});
		}
		close() {
			// The confirmation button holds a promise of the box: resolving it is what takes the
			// waiting off the button and closes the dialog.
			if (this.request !== null) {
				this.#settleRequest(true);
				return;
			}
			this.box.close();
		}
		#createBox() {
			return ui_dialogs_messagebox.MessageBox.create({
				title: this.#title(),
				message: this.container,
				yesCaption: main_core.Loc.getMessage('BRCW_TYPE_REMOVE_YES'),
				modal: true,
				buttons: ui_dialogs_messagebox.MessageBoxButtons.YES_CANCEL,
				useAirDesign: true,
				popupOptions: {
					id: `booking-resource-type-remove-confirm-${this.typeId}`,
					closeByEsc: true,
					closeIcon: true,
					closeIconSize: main_popup.CloseIconSize.LARGE,
					events: {
						onPopupClose: () => this.#destroy()
					}
				},
				// The button waits for the removal instead of closing the dialog: a failure has to land
				// in front of the user, and only a success takes the dialog away.
				onYes: () => {
					const dialog = this.#dialog();
					if (dialog === null || !dialog.canConfirm) {
						return false;
					}
					return new Promise((resolve, reject) => {
						this.request = {
							resolve,
							reject
						};
						dialog.confirm();
					});
				},
				onCancel: () => {
					this.box.close();
				}
			});
		}

		// The body lives as long as the dialog does, so every read of it goes through here: the
		// reference is already gone while the popup is being taken apart.
		#dialog() {
			return this.body?.$refs?.dialog ?? null;
		}
		#canConfirm() {
			return this.#dialog()?.canConfirm === true;
		}
		#title() {
			return this.#dialog()?.needsTarget === true ? main_core.Loc.getMessage('BRCW_TYPE_REMOVE_TARGET_TITLE') : main_core.Loc.getMessage('BRCW_TYPE_REMOVE_TITLE');
		}
		#syncTitle() {
			this.box.setTitle(this.#title());
		}
		#syncConfirmButton() {
			this.box.getYesButton().setDisabled(!this.#canConfirm());
		}
		#answerWith(confirmed, targetTypeId) {
			const answer = this.answer;
			this.answer = null;
			answer?.({
				confirmed,
				targetTypeId
			});
		}
		#settleRequest(isDone) {
			const request = this.request;
			this.request = null;
			if (isDone) {
				request?.resolve();
				return;
			}
			request?.reject();
		}
		#destroy() {
			this.#settleRequest(true);
			this.#answerWith(false, null);
			this.unwatchConfirm?.();
			this.unwatchConfirm = null;
			this.application.unmount();
		}
	}

	class RemoveResourceType {
		#resourceType;
		#onHold;
		#onRelease;
		// One removal keeps one dialog, and the removal owns it: two removals running at once each
		// answer their own dialog instead of fighting over a shared one.
		#confirmation = null;
		constructor(resourceType, {
			onHold,
			onRelease
		} = {}) {
			this.#resourceType = resourceType;
			this.#onHold = onHold ?? (() => {});
			this.#onRelease = onRelease ?? (() => {});
		}
		async run() {
			this.#onHold();
			try {
				await this.#removeWithConfirmation();
			} finally {
				this.#onRelease();
			}
		}
		async #removeWithConfirmation() {
			let resourceType = this.#resourceType;
			let errorPhrase = '';
			let isTargetDeleted = false;

			// The dialog is asked anew after every failure: it stays the same dialog, redrawn with what
			// the server answered, and the removal is final, so no cancellable balloon here.
			for (;;) {
				// eslint-disable-next-line no-await-in-loop
				const {
					confirmed,
					targetTypeId
				} = await this.#dialog().ask(resourceType, {
					errorPhrase,
					isTargetDeleted
				});
				if (!confirmed) {
					return;
				}

				// eslint-disable-next-line no-await-in-loop
				const [error] = await booking_feature_resourceType.resourceTypeFeature.remove(Number(resourceType.id), targetTypeId);
				if (error === null) {
					this.#dialog().close();
					this.#notifyRemoved();
					return;
				}
				const failure = this.#failureOf(error);
				const actualType = failure?.customData?.resourceType ?? null;
				if (failure?.code === booking_const.ErrorCode.ResourceTypeHasResources && actualType !== null) {
					// The fresh counter comes with the error: the dialog asks the server nothing.
					resourceType = actualType;
					errorPhrase = '';
					isTargetDeleted = false;
					continue;
				}

				// The type chosen for the transfer is gone, not the one being removed: the dialog stays
				// open, marks the field and waits for another target instead of reporting a removal
				// that never happened (ERR-007).
				if (failure?.code === booking_const.ErrorCode.ResourceTypeTargetNotFound) {
					errorPhrase = '';
					isTargetDeleted = true;
					continue;
				}
				isTargetDeleted = false;
				errorPhrase = failure?.code === booking_const.ErrorCode.ResourceTypeNotFound ? 'BRCW_TYPE_ERROR_ALREADY_DELETED' : 'BRCW_TYPE_ERROR_REMOVE_FAILED';
			}
		}
		#dialog() {
			this.#confirmation ??= new RemoveTypeConfirmation(this.#resourceType, this.#adsTypes());
			return this.#confirmation;
		}

		// The envelope of the response carries the errors in a list, a rejected request carries the
		// error alone: both shapes end up in the error slot of the service.
		#failureOf(error) {
			return error?.errors?.[0] ?? error ?? null;
		}
		#adsTypes() {
			return booking_lib_store.bookingStore.get()?.state?.[booking_const.Model.ResourceCreationWizard]?.advertisingResourceTypes ?? [];
		}
		#notifyRemoved() {
			ui_notificationManager.Notifier.notify({
				id: main_core.Text.getRandom(),
				text: main_core.Loc.getMessage('BRCW_TYPE_REMOVED_NOTIFY')
			});
		}
	}

	exports.RemoveResourceType = RemoveResourceType;
	exports.RemoveTypeConfirmation = RemoveTypeConfirmation;
	exports.RemoveTypeDialog = RemoveTypeDialog;
	exports.TargetTypeField = TargetTypeField;

})(this.BX.Booking.Lib = this.BX.Booking.Lib || {}, BX, BX.UI.NotificationManager, BX.UI.Notification, BX.Booking.Const, BX.Booking.Lib, BX.Booking.Feature, BX.Main, BX.UI.Dialogs, BX.Vue3);
//# sourceMappingURL=remove-resource-type.bundle.js.map
