/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core) {
	'use strict';

	const INSTANCE_PREFIX = 'FolderListClass_';
	class MountSingletonManager {
		#container = null;
		#mounted = false;
		ensure(mount) {
			if (this.#mounted && this.#container !== null) {
				return this.#container;
			}
			const container = main_core.Tag.render`
			<div class="disk-docked-uploader --ui-context-content-light" data-a11y-ignore-inert="true"></div>
		`;
			main_core.Dom.append(container, document.body);
			this.#container = container;
			this.#mounted = true;
			if (main_core.Type.isFunction(mount)) {
				mount(container);
			}
			return container;
		}
		isMounted() {
			return this.#mounted;
		}
		getContainer() {
			return this.#container;
		}
		getInstancesShowingFolder(folderId) {
			const disk = main_core.Reflection.getClass('BX.Disk');
			if (!main_core.Type.isObjectLike(disk)) {
				return [];
			}
			const result = [];
			Object.keys(disk).forEach(key => {
				if (!key.startsWith(INSTANCE_PREFIX)) {
					return;
				}
				const instance = disk[key];
				if (!main_core.Type.isObjectLike(instance) || !main_core.Type.isFunction(instance.getDockedUploaderContext)) {
					return;
				}
				const context = instance.getDockedUploaderContext();
				if (main_core.Type.isObjectLike(context) && Number(context.folderId) === folderId) {
					result.push(instance);
				}
			});
			return result;
		}
	}
	const MountSingleton = new MountSingletonManager();

	exports.MountSingleton = MountSingleton;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX);
//# sourceMappingURL=mount-singleton.bundle.js.map
