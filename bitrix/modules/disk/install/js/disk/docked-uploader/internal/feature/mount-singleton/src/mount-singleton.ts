import { Dom, Reflection, Tag, Type } from 'main.core';

const INSTANCE_PREFIX = 'FolderListClass_';

/**
 * Structural view of a legacy folder.list instance. Each instance registers itself
 * globally as BX.Disk['FolderListClass_' + componentId] (template.php) and exposes its
 * live storage/folder context plus the grid wrapper it drives.
 */
export type FolderListInstance = {
	getDockedUploaderContext?: () => { storageId?: number; folderId?: number; componentId?: string };
	commonGrid?: { reload?: (url?: string) => unknown };
};

/**
 * Guarantees exactly one docked-uploader widget per document (ADR document-level
 * singleton invariant). The extension bundle loads once, so a single module-level
 * instance is the guard: `ensure()` creates the body container and runs the mount
 * callback once; every later call - from another folder.list instance, including
 * sliders - is a no-op that just returns the existing container.
 *
 * It also owns the live registry of folder.list instances (page + sliders). Rather
 * than bookkeeping registrations, it reads the live instances straight from the
 * BX.Disk registry on demand: an instance reports its current folder through
 * getDockedUploaderContext(), and a closed slider drops out of the registry on its
 * own, so grid-refresh (P2.T5) always targets exactly the instances showing a folder.
 */
class MountSingletonManager
{
	#container: HTMLElement | null = null;
	#mounted: boolean = false;

	ensure(mount: (container: HTMLElement) => void): HTMLElement
	{
		if (this.#mounted && this.#container !== null)
		{
			return this.#container;
		}

		// A modal popup or a slider marks every body child around it `inert` (ui.a11y FocusTrap,
		// isolateOutside). The widget is drawn above them and has to stay usable, like the
		// notification balloons that opt out the same way.
		const container = Tag.render`
			<div class="disk-docked-uploader --ui-context-content-light" data-a11y-ignore-inert="true"></div>
		`;
		Dom.append(container, document.body);
		this.#container = container;
		this.#mounted = true;

		if (Type.isFunction(mount))
		{
			mount(container);
		}

		return container;
	}

	isMounted(): boolean
	{
		return this.#mounted;
	}

	getContainer(): HTMLElement | null
	{
		return this.#container;
	}

	// Live folder.list instances currently showing the given folder - the registry the
	// targeted grid refresh (AC-070) consults. No open instance shows the folder -> [].
	getInstancesShowingFolder(folderId: number): FolderListInstance[]
	{
		const disk = Reflection.getClass('BX.Disk') as unknown as Record<string, unknown> | undefined;
		if (!Type.isObjectLike(disk))
		{
			return [];
		}

		const result: FolderListInstance[] = [];
		Object.keys(disk).forEach((key) => {
			if (!key.startsWith(INSTANCE_PREFIX))
			{
				return;
			}

			const instance = disk[key] as FolderListInstance;
			if (!Type.isObjectLike(instance) || !Type.isFunction(instance.getDockedUploaderContext))
			{
				return;
			}

			const context = instance.getDockedUploaderContext();
			if (Type.isObjectLike(context) && Number(context.folderId) === folderId)
			{
				result.push(instance);
			}
		});

		return result;
	}
}

export const MountSingleton = new MountSingletonManager();
