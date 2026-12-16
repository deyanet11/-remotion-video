// See all configuration options: https://remotion.dev/docs/config
// Each option also is available as a CLI flag: https://remotion.dev/docs/cli

// Note: When using the Node.JS APIs, the config file doesn't apply. Instead, pass options directly to the APIs

import { Config } from "@remotion/cli/config";

Config.setRspack(true);
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);

// Use the pre-installed headless Chromium shell (no browser download needed)
// and a software WebGL backend so Three.js renders in a GPU-less container.
Config.setBrowserExecutable("/opt/pw-browsers/chromium_headless_shell");
Config.setChromiumOpenGlRenderer("angle");
Config.setConcurrency(4);
