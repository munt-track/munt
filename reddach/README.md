<img src="rat.webp" width="220" alt="A corroded rat">

# Reddach

An unfiltered chatbot that runs entirely in your browser. No install, no account, no server.

## How it works

It's a static page. [wllama](https://github.com/ngxson/wllama) (llama.cpp for the web) runs a
[Dolphin 3.0](https://huggingface.co/dphn) model on the visitor's own device, using the graphics card when the browser allows it.
The first visit loads the model from Hugging Face into browser storage (0.4, 0.8 or 2 GB); later visits reuse it.
Messages never leave the device.

Reddach is for adults. Replies can be offensive or wrong.

Live at https://munt-track.github.io/munt/reddach/

## Try it locally

`python3 -m http.server` in this folder, then open http://localhost:8000

## Change things

- Personality and models: top of `app.js`
- Looks: `style.css`, and the rat in `rat.svg` (exported to `rat.webp` and `face.png`)

## Credits

Built with Llama. The models are Dolphin 3.0 by Dolphin / Cognitive Computations, based on Qwen 2.5 0.5B (Apache 2.0) and on Meta's Llama 3.2, which is covered by the
[Llama 3.2 Community License](https://www.llama.com/llama3_2/license/). GGUF files by bartowski.
wllama is MIT licensed. The Pirata One font is under the SIL Open Font License. Both licences are in `vendor/`.
