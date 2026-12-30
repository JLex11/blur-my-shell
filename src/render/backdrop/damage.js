import { is_allocated } from '../../conveniences/utils.js';

const captures = new Set();
export let fastKawaseRedraws = false;

export function setFastKawaseRedraws(enabled) {
    if (fastKawaseRedraws === enabled)
        return;

    fastKawaseRedraws = enabled;
    // A pending clip belongs to the old policy. Refresh every view once
    // so switching back also repairs any stale edges left by fast mode.
    for (const capture of captures) {
        capture.cadence?.reset();
        for (const target of capture.targets.values()) {
            target.pendingDamage = null;
            target.valid = false;
        }
        capture.get_actor()?.queue_redraw();
    }
}

export function registerBackdrop(capture) {
    captures.add(capture);
}

export function unregisterBackdrop(capture) {
    captures.delete(capture);
}

function overlaps(a, b) {
    return a.origin.x < b.origin.x + b.size.width
        && b.origin.x < a.origin.x + a.size.width
        && a.origin.y < b.origin.y + b.size.height
        && b.origin.y < a.origin.y + a.size.height;
}

export function queueBackdropRedraw(actor) {
    if (!actor?.mapped || !is_allocated(actor)) {
        actor?.queue_redraw();
        return;
    }

    const affected = [{ actor, bounds: actor.get_transformed_extents() }];
    const candidates = new Map();
    for (const capture of captures) {
        const other = capture.get_actor();
        if (other !== actor && other?.mapped && is_allocated(other))
            candidates.set(other, other.get_transformed_extents());
    }

    for (let index = 0; index < affected.length; index++) {
        for (const [other, bounds] of candidates) {
            if (!overlaps(affected[index].bounds, bounds))
                continue;
            affected.push({ actor: other, bounds });
            candidates.delete(other);
        }
    }

    for (const surface of affected)
        surface.actor.queue_redraw();
}
