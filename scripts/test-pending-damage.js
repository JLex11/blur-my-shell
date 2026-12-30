// Run with gjs -m and Mutter's library and typelib paths.
import Mtk from 'gi://Mtk';
import { BlurCadence } from '../src/effects/blur/cadence.js';
import { kawaseDamage, localDamageBounds, redrawClip } from '../src/effects/blur/kawase_damage.js';
import { getKawaseConfiguration } from '../src/effects/blur/kawase_sampling.js';
import { coversCapture, queueDamageRedraw } from '../src/render/backdrop/capture_damage.js';
import {
    fastKawaseRedraws, registerBackdrop, setFastKawaseRedraws, unregisterBackdrop,
} from '../src/render/backdrop/damage.js';

function check(condition, description) {
    if (!condition)
        throw new Error(description);
}

const geometry = {
    sourceX: 0, sourceY: 0, width: 1024, height: 80, copyWidth: 1024, copyHeight: 80,
};
const { width, height } = geometry;
const full = { x: 0, y: 0, width, height };
const { passes } = getKawaseConfiguration(30);
const clips = [];
const actor = { queue_redraw_with_clip: clip => clips.push(clip) };
function paint(target, rect) {
    const local = localDamageBounds([rect], geometry);
    if (!local) {
        target.pendingDamage = null;
        check(coversCapture([rect], geometry), 'Expected a complete paint');
        return;
    }
    const damage = kawaseDamage(local, width, height, passes);
    if (!target.pendingDamage)
        damage.clip = new Mtk.Rectangle(redrawClip(damage.output, 1, width, height));
    queueDamageRedraw(actor, target, damage, () => clips.push(full), fastKawaseRedraws);
}

// The second strip (x=319) fits exactly in the first halo. A third one
// (x=383) can arrive during the repair. There must be no exposed edge.
const first = {};
const second = {};
for (let i = 0; i < 3; i++) {
    paint(first, { x: 250, y: 0, width: 14, height });
    const halo = clips.pop();
    check(halo.x === 179 && halo.width === 154, 'Wrong first halo');
    paint(second, { x: 600, y: 0, width: 14, height });
    check(clips.pop().width < width && second.pendingDamage, 'Another view inherited the repair');
    paint(first, halo);
    check(clips.pop() === full && !first.pendingDamage, 'Ambiguous clip did not request full coverage');
    paint(first, full);
    check(!first.pendingDamage && !clips.length, 'Repair fed back into itself');
    paint(second, full);
    check(!second.pendingDamage && !clips.length, 'Full damage kept a pending clip');
}

const strip = { x: 250, y: 0, width: 14, height };
let redraws = 0;
const capture = {
    cadence: new BlurCadence(),
    reusableCapture: {},
    actorGeometry: [],
    revision: 1,
    targets: new Map([[1, first], [2, second]]),
    get_actor: () => ({ queue_redraw: () => redraws++ }),
};
registerBackdrop(capture);
capture.cadence.decide(capture, false, true, 1000);
check(capture.cadence.canDefer(capture, 16000), 'Expected the 30 FPS limit before switching');
for (const target of capture.targets.values()) {
    target.valid = true;
    paint(target, strip);
    clips.pop();
}
setFastKawaseRedraws(true);
setFastKawaseRedraws(true);
check(redraws === 1, 'Switching modes should redraw each backdrop once');
check(!capture.cadence.canDefer(capture, 16000), 'Switching modes deferred the repair');
for (const target of capture.targets.values())
    check(!target.pendingDamage && !target.valid, 'Mode switch kept a stale view');

paint(first, strip);
const halo = clips.pop();
check(halo.width === 154, 'Fast mode skipped the clipped redraw');
paint(first, halo);
check(!first.pendingDamage && !clips.length, 'Fast mode queued an extra repair');

setFastKawaseRedraws(false);
check(redraws === 2, 'Returning to conservative mode should repair stale edges');
paint(first, strip);
paint(first, clips.pop());
check(clips.pop() === full, 'Conservative repair did not resume');
unregisterBackdrop(capture);
