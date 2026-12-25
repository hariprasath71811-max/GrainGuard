# GrainGuard IEEE Paper — Overleaf Guide

## Package Contents
- `GrainGuard_Overleaf.zip` — Ready-to-upload Overleaf archive (`GrainGuard_Paper.tex` + `figures/` at zip root)
- `GrainGuard_Paper.tex` — IEEEtran conference paper source (`\documentclass[conference]{IEEEtran}`)
- `figures/fig1_dry.png` — Figure 1: Open Air baseline (`3134 mV`, `100%` ADC, `0.0%` moisture, Alert OFF)
- `figures/fig2_water.jpg` — Figure 2: Water immersion (`1394 mV`, `38%` ADC, `89.8%` moisture, Alert ACTIVE)
- `figures/fig3_damp.jpg` — Figure 3: Damp grain (`2864 mV`, `86%` ADC, `48.3%` moisture, Alert ACTIVE)
- `figures/fig4_telegram.jpg` — Figure 4: GPIO 18 bag counter (`1/10`) & GPIO 19 `Sent Telegram Batch Summary!`

## Upload & Compile in Overleaf (3 Steps)
1. Open [overleaf.com](https://www.overleaf.com), click **New Project** -> **Upload Project**, and select `GrainGuard_Overleaf.zip`.
2. Open **Menu** (top-left) and verify **Compiler** is set to `pdfLaTeX` and **Main document** is `GrainGuard_Paper.tex`.
3. Click **Recompile** to build the two-column IEEE conference PDF, then download with **Download PDF**.
