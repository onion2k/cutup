// The one door into whisper.cpp: a model from memory, a stretch of sound, and the tokens that were heard in it. All else, such
// as what is a word and what is only noise, is seen to in TypeScript, in `src/ears/words.ts`, where a test can reach it.
#include "whisper.h"

#include <cstdint>
#include <vector>

namespace {
// As `ears.ts` reads it: 20 bytes to each.
struct Token {
    // Which segment it is of, and the chance that nobody speaks in it.
    int32_t segment;
    float silent;
    // How sure the model is of it, as the logarithm of a chance.
    float sure;
    // When it is over, in hundredths of a second.
    int32_t ends;
    // Its letters, which may be only a part of one.
    const char * text;
};
whisper_context * context = nullptr;
std::vector<Token> tokens;
void quiet(ggml_log_level, const char *, void *) {}
} // namespace

extern "C" {
// Whether it could be opened. The bytes may be let go of after.
int ears_open(void * model, size_t length) {
    whisper_log_set(quiet, nullptr);
    whisper_context_params params = whisper_context_default_params();
    params.use_gpu = false;
    // When each word is over goes by which parts of the sound the model minds as it says it, by those heads of it that are known
    // to. The quicker way to work those out keeps nothing of them.
    params.flash_attn = false;
    params.dtw_token_timestamps = true;
    params.dtw_aheads_preset = WHISPER_AHEADS_BASE_EN;
    params.dtw_mem_size = 64 << 20;
    context = whisper_init_from_buffer_with_params(model, length, params);
    return context != nullptr;
}

// How many tokens it heard, or less than none if it fell over. With several beams it goes some way down as many paths at once.
int ears_hear(const float * sound, int length, int beams) {
    tokens.clear();
    whisper_full_params params =
        whisper_full_default_params(beams > 1 ? WHISPER_SAMPLING_BEAM_SEARCH : WHISPER_SAMPLING_GREEDY);
    params.n_threads = 1;
    params.print_progress = false;
    params.language = "en";
    params.no_context = true;
    // Not the signs that stand for sounds.
    params.suppress_nst = true;
    // No second try by chance, or the same sound would not give the same words.
    params.temperature_inc = 0;
    params.greedy.best_of = 1;
    params.beam_search.beam_size = beams;
    if (whisper_full(context, params, sound, length) != 0) return -1;
    for (int i = 0; i < whisper_full_n_segments(context); i++)
        for (int j = 0; j < whisper_full_n_tokens(context, i); j++) {
            const whisper_token_data data = whisper_full_get_token_data(context, i, j);
            if (data.id >= whisper_token_eot(context)) continue;
            tokens.push_back({ i, whisper_full_get_segment_no_speech_prob(context, i), data.plog, (int32_t) data.t_dtw,
                               whisper_full_get_token_text(context, i, j) });
        }
    return (int) tokens.size();
}

const Token * ears_tokens() { return tokens.data(); }
}
