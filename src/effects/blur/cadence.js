const FPS = 30;

// Keep the phase across small scheduling delays so a 60 Hz frame arriving
// just before the deadline doesn't turn a 30 Hz target into 20 Hz.
export class BlurCadence {
    reset() {
        this.capture = null;
        this.deadline = 0;
        this.partialPasses = 0;
    }

    canDefer(backdrop, now) {
        return this.limited && now < this.deadline && this.capture === backdrop.reusableCapture
            && this.geometry === backdrop.actorGeometry && this.revision === backdrop.revision;
    }

    decide(backdrop, valid, limited, now, capture = backdrop.reusableCapture) {
        const same = valid && this.capture === capture
            && this.geometry === backdrop.actorGeometry && this.limited === limited;
        if (same && this.revision === backdrop.revision)
            return backdrop.deferred ? 'throttled' : 'unchanged';
        if (same && limited && now < this.deadline)
            return 'throttled';

        this.capture = capture;
        this.geometry = backdrop.actorGeometry;
        this.limited = limited;
        this.revision = backdrop.revision;
        // Overlapping backdrops can start a frame apart. With independent
        // phases each deferred redraw can keep the other backdrop running.
        const next = Math.floor(now * FPS / 1e6) + 1;
        this.deadline = Math.ceil(next * 1e6 / FPS);
        return 'refresh';
    }
}
