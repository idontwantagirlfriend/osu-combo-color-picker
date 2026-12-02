# osu! Combo Color Picker

A lightweight web tool for picking, previewing, and tweaking `skin.ini` combo colors on osu! hitcircles.

![osu! Combo Color Picker](doc/Screenshot%202026-12-03%20050031.png)

## Features

- **RGB & HSB Color Picker**: 2D Saturation/Brightness palette, Hue slider, Hex input, preset swatches, and per-channel sliders (`RGB`, `HSB`, or `Both`).
- **Global Offset Knobs**: Shift any RGB/HSB channel across all combo colors at once (`Alt + Click` or double-click to reset, `Ctrl + Click` to apply permanently to sliders, `Shift + Drag` for fine tuning).
- **Playfield Hitcircle Preview**: Renders 4 hitcircles per combo (`hitcircle` tinted, `hitcircleoverlay` untinted on top, stub assets ignored). Drag handles or use `↑`/`↓` keys on focused entries to reorder.
- **Two-Way `skin.ini` Editor**: Live-syncs `Combo1..Combo8` lines with multi-cursor editing (`Ctrl + D`), line nudging (`Alt + ↑/↓`), and line duplication (`Alt + Shift + ↑/↓`).
- **Custom Skin Assets**: Click or drop custom `hitcircle.png` / `hitcircleoverlay.png` onto the top-right status pills (right-click to reset).

## Usage

Open `index.html` directly in a browser, or serve locally:

```bash
python3 -m http.server 8000
```
