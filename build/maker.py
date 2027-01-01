"""Makes what `maker.ts` asks for with Stable Audio 3 Medium, one line of JSON for each take and one in answer.

It is given the folder that Stable Audio's own code is in, and is run by the Python there. Each take is their own `main`, as
from a command line, by which the first sounds were made, but for how it is written: theirs cuts off all that is over full
volume. Their models are let go of after each, so that it holds little while nothing is asked of it.
"""

import json
import os
import sys
from pathlib import Path

PLACE = Path(sys.argv[1]).resolve()
MLX = PLACE / "optimized" / "mlx"
# Nothing is ever fetched: what is not on this computer is an error.
os.environ.update(HF_HUB_OFFLINE="1", HF_HOME=str(PLACE.parent / ".cache" / "huggingface"))
sys.path.insert(0, str(MLX / "scripts"))

# Whatever their code prints goes where errors go, or it would be taken for an answer.
answers, sys.stdout = sys.stdout, sys.stderr

import mlx.core as mx  # noqa: E402
import numpy as np  # noqa: E402
import sa3_mlx  # noqa: E402
import soundfile as sf  # noqa: E402

# As near to full volume as a moment may come, as an MP3 goes a little over what it is made from.
MOST = 0.89
# What is quieter than this at either end is no part of it, and how much is left of that, in seconds.
QUIET, BEFORE, AFTER = 0.001, 0.01, 0.2


def heard(sound, window):
    """Which stretches of so many moments are louder than what is no part of it."""
    count = sound.shape[1] // window
    each = sound[:, : count * window].reshape(sound.shape[0], count, window)
    return np.flatnonzero(np.sqrt(np.mean(each**2, axis=(0, 2))) > QUIET)


def trimmed(sound, rate, both):
    """Without the silence at its end, or music would seem longer than it is, and of an effect without that before it, or its
    hit would come late. The end is looked for in longer stretches, as one crackle in the hiss after music is not its end."""
    short, long = max(1, rate // 500), max(1, rate // 20)
    first, last = heard(sound, short), heard(sound, long)
    if not len(first) or not len(last):
        return sound
    begins = max(0, int(first[0]) * short - int(BEFORE * rate)) if both else 0
    sound = sound[:, begins : (int(last[-1]) + 1) * long + int(AFTER * rate)].copy()
    if begins:
        sound[:, :short] *= np.linspace(0, 1, short)
    return sound


def make(wish):
    def keep(path, sound, sample_rate=sa3_mlx.SAMPLE_RATE):
        sound = np.asarray(sound, dtype=np.float32)
        if not np.isfinite(sound).all():
            raise RuntimeError("There is something in it that is no sound.")
        peak = float(np.abs(sound).max())
        if peak > MOST:
            sound = sound * (MOST / peak)
        # After that, or hiss that is then too quiet to hear would still count.
        sound = trimmed(sound, sample_rate, wish["make"] == "effect")
        sf.write(path, sound.T, sample_rate, subtype="PCM_24")

    sa3_mlx.save_wav = keep
    # With `=`, or words that begin with a dash would be taken for a setting.
    sys.argv = ["sa3", f"--prompt={wish['says']}", "--dit=medium", "--decoder=same-l", f"--seconds={wish['seconds']}", "--steps=8", f"--seed={wish['seed']}", f"--out={wish['to']}"]  # fmt: skip
    sa3_mlx.main()
    if not Path(wish["to"]).exists():
        raise RuntimeError("The model gave nothing.")


for line in sys.stdin:
    try:
        make(json.loads(line))
        answer = {"done": True}
    except (Exception, SystemExit) as error:
        print(repr(error), file=sys.stderr, flush=True)
        answer = {"wrong": "The model could not make it. Why is where Cutup was started."}
    try:
        mx.clear_cache()
    except AttributeError:
        pass
    answers.write(json.dumps(answer) + "\n")
    answers.flush()
