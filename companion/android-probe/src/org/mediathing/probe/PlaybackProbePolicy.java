package org.mediathing.probe;

/** Diagnostic only. Android PlaybackState constants: PAUSED=2, PLAYING=3,
 * ACTION_PAUSE=2, ACTION_PLAY=4, ACTION_SEEK_TO=256. */
final class PlaybackProbePolicy {
    static long plan(String action, int state, long actions, long position, long duration) {
        switch (action) {
            case "pause":
                if (state != 3 || (actions & 2L) == 0) throw new IllegalArgumentException("not-playing-or-pause-not-advertised");
                return -1;
            case "play":
                if (state != 2 || (actions & 4L) == 0) throw new IllegalArgumentException("not-paused-or-play-not-advertised");
                return -1;
            case "back10": case "forward10":
                if (state != 2 || (actions & 256L) == 0 || position < 0 || position > Long.MAX_VALUE - 10000)
                    throw new IllegalArgumentException("pause-first-and-require-seek-support-and-position");
                if (duration > 0 && position > duration) throw new IllegalArgumentException("position-exceeds-duration");
                long target = action.equals("back10") ? Math.max(0, position - 10000) : position + 10000;
                if (duration > 0) target = Math.min(target, Math.max(0, duration - 1));
                if (target == position || (action.equals("forward10") && target < position))
                    throw new IllegalArgumentException("no-valid-seek-target");
                return target;
            default: throw new IllegalArgumentException("unknown-action");
        }
    }
}
