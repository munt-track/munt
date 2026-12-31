<img src="rat.svg" width="100" alt="Reddach the rat">

# Reddach

An unfiltered chatbot that runs entirely in your browser. No install, no account, no server.

Live at https://munt-track.github.io/munt/reddach/

Reddach is for adults. Replies can be offensive or wrong.

## How it works

It's a static page that runs a [Dolphin 3.0](https://huggingface.co/dphn) model on the visitor's own device. The first
visit downloads the model from Hugging Face into browser storage (0.4, 0.8 or 2 GB); later visits reuse it. Messages never
leave the device, with one exception: pressing "Check Wikipedia" sends that question to Wikipedia. Plain sums are worked out
in code (`help.js`), and messages that suggest a crisis get a fixed answer with help lines.

There are two engines, both builds of [wllama](https://github.com/ngxson/wllama) (llama.cpp for the web):

- **Full** (`vendor/wllama.*`): all processor cores and the graphics card. Used on Android and computers.
- **Lean** (`vendor/lean.*`): one core and as little memory as possible. Used on iPhone, iPad and Safari, where tabs that use
  too much memory are killed and the full engine doesn't work. It is an older wllama with a new loader: see `vendor/lean-src`.

If the engine crashes it restarts one step safer (graphics card, processor, lean). If the whole tab is killed, the next
visit starts with the lighter setup.

## Running mode

`run/` is a small, separate, clean page for track and cross country runners: a training plan, paces and splits. Choosing a
CHSAA class (optional, off by default) adds Colorado season dates and state qualifying times. It uses no AI model. `train.js` does the maths (Daniels and Gilbert formula) and builds the plan, `coach.js`
holds the written answers. Season dates, rules and 2026 seed times come from CHSAA and need updating each year.

## Files

- `app.js`: the page. The personality is at the top.
- `engines.js`: models and engines. `store.js`: resumable model download.
- `isolate.js`: adds the headers the full engine needs, which GitHub Pages can't send.

To run it locally, use `python3 -m http.server` in this folder and open http://localhost:8000

## Credits

Built with Llama. The models are Dolphin 3.0 by Dolphin / Cognitive Computations, based on Qwen 2.5 0.5B (Apache 2.0) and on
Meta's Llama 3.2, which is covered by the [Llama 3.2 Community License](https://www.llama.com/llama3_2/license/).
GGUF files by bartowski. wllama is MIT licensed; its licence is in `vendor/`.
