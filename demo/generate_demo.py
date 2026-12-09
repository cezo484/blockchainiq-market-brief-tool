#!/usr/bin/env python3
"""Generate demo PNGs from the free Blockchain IQ sample output.

Run from the project root after refreshing demo/sample-output.json:
    node src/cli.js sample > demo/sample-output.json
    python3 demo/generate_demo.py
"""

import json
import textwrap
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch

ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT / "demo"
SAMPLE = json.loads((DEMO / "sample-output.json").read_text(encoding="utf-8"))

BG = "#0b1220"
PANEL = "#111c30"
PANEL_2 = "#16263f"
TEXT = "#eef4ff"
MUTED = "#9fb3d1"
ACCENT = "#5ee1a6"
ACCENT_2 = "#6cb8ff"
WARN = "#ffd166"


def save(fig, name):
    path = DEMO / name
    fig.savefig(path, dpi=180, facecolor=fig.get_facecolor(), bbox_inches="tight")
    plt.close(fig)
    print(path)


def card(ax, x, y, w, h, face=PANEL, edge="#29456e", radius=0.018):
    patch = FancyBboxPatch(
        (x, y),
        w,
        h,
        boxstyle=f"round,pad=0.006,rounding_size={radius}",
        facecolor=face,
        edgecolor=edge,
        linewidth=1.1,
    )
    ax.add_patch(patch)
    return patch


def sample_card():
    fig, ax = plt.subplots(figsize=(10.5, 5.9))
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(BG)
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")

    ax.text(0.045, 0.93, "Blockchain IQ free sample", color=TEXT, fontsize=22, weight="bold")
    ax.text(
        0.045,
        0.885,
        f"{SAMPLE['title']}  |  as of {SAMPLE['asOf']}  |  refreshed {SAMPLE['refreshedAt']}",
        color=MUTED,
        fontsize=10.5,
    )

    metrics = [
        ("Transactions", f"{SAMPLE['transactions']['value']:,}", SAMPLE["transactions"]["basis"]),
        (
            "Active addresses",
            f"{SAMPLE['activeAddresses']['value']:,}",
            SAMPLE["activeAddresses"]["basis"],
        ),
        ("Fees", f"{SAMPLE['fees']['value']:.3f} BTC", SAMPLE["fees"]["basis"]),
    ]
    for i, (label, value, basis) in enumerate(metrics):
        x = 0.045 + i * 0.315
        card(ax, x, 0.58, 0.285, 0.22, face=PANEL_2)
        ax.text(x + 0.025, 0.745, label.upper(), color=MUTED, fontsize=9, weight="bold")
        ax.text(x + 0.025, 0.675, value, color=TEXT, fontsize=21, weight="bold")
        ax.text(
            x + 0.025,
            0.655,
            "\n".join(textwrap.wrap(basis, width=34)),
            color=MUTED,
            fontsize=6.8,
            va="top",
        )

    card(ax, 0.045, 0.18, 0.91, 0.29, face=PANEL)
    ax.text(0.075, 0.41, "What the tool returns", color=TEXT, fontsize=14, weight="bold")
    lines = [
        "Sample mode validates the free response before any payment path is used.",
        "Paid mode adds sections: market pulse, leaders, trend mix, risk watch, events.",
        "Every paid result must include a successful PAYMENT-RESPONSE receipt with a transaction hash.",
    ]
    for i, line in enumerate(lines):
        ax.text(0.075, 0.355 - i * 0.055, f"•  {line}", color=MUTED, fontsize=10)

    ax.text(0.045, 0.085, "Generated locally from demo/sample-output.json. No paid call was made.", color=WARN, fontsize=9.5)
    save(fig, "sample-brief-card.png")


def flow_diagram():
    fig, ax = plt.subplots(figsize=(10.5, 5.9))
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(BG)
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")

    ax.text(0.045, 0.93, "Guarded x402 flow", color=TEXT, fontsize=22, weight="bold")
    ax.text(
        0.045,
        0.885,
        "The signer is created only after the unpaid quote passes every check.",
        color=MUTED,
        fontsize=10.5,
    )

    steps = [
        ("1. Quote", "Unpaid request\nHTTP 402", ACCENT_2),
        ("2. Validate", "exact + Base\nUSDC + payee\n<= $0.01", ACCENT),
        ("3. Paid call", "Approval-gated\nx402 payment", WARN),
        ("4. Receipt", "PAYMENT-RESPONSE\nsuccess + tx hash", ACCENT),
        ("5. Brief", "Sections, metrics\ntakeaways", ACCENT_2),
    ]
    for i, (title, body, color) in enumerate(steps):
        x = 0.035 + i * 0.19
        card(ax, x, 0.48, 0.165, 0.27, face=PANEL_2, edge=color)
        ax.text(x + 0.0825, 0.70, title, color=TEXT, fontsize=12, weight="bold", ha="center")
        ax.text(x + 0.0825, 0.575, body, color=MUTED, fontsize=8.5, ha="center", va="center")
        if i < len(steps) - 1:
            ax.add_patch(
                FancyArrowPatch(
                    (x + 0.17, 0.615),
                    (x + 0.205, 0.615),
                    arrowstyle="-|>",
                    mutation_scale=13,
                    color=MUTED,
                    linewidth=1.2,
                )
            )

    card(ax, 0.045, 0.16, 0.91, 0.20, face=PANEL)
    ax.text(0.075, 0.315, "Fail-closed rules", color=TEXT, fontsize=13, weight="bold")
    rules = [
        "Wrong network, asset, payee, scheme, or amount: stop before signing.",
        "Missing or failed settlement receipt: treat the paid response as an error.",
        "Malformed brief payload: fail loudly instead of inventing a summary.",
    ]
    for i, rule in enumerate(rules):
        ax.text(0.075, 0.265 - i * 0.045, f"•  {rule}", color=MUTED, fontsize=9.5)

    save(fig, "flow-diagram.png")


if __name__ == "__main__":
    sample_card()
    flow_diagram()
