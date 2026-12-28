<div align="center">

# Scales of Peace

**A pet research project: AI weighs official news about the war in Ukraine and estimates the chance of a ceasefire**

English · [Українська](README.uk.md)

<img src="docs/screenshot-en.jpg" alt="A robot Themis holds scales: many red grains of war on the left pan, a few golden grains of peace on the right" width="100%">

### [Open the site](https://vitalii0088.github.io/terezy-myru/en/)

[Method](docs/methodology.md) · [Model comparison](reports/models.md) · [Data](reports/data.md) · [Contributing](CONTRIBUTING.md)

<sub>These documents are in Ukrainian; the method has an English abstract. The site itself is in both languages.</sub>

</div>

> [!IMPORTANT]
> **This is one person's pet project, not proof.** All the analysis is made by AI, and it may be wrong. The estimates prove nothing and are not advice. [Details](DISCLAIMER.md).

A blindfolded robot Themis holds antique scales. Every grain on them is a real news item published since 24 February 2022. Zoom in to see its text, its source and why it lies where it does.

## What I want to find out

- What official news alone, weighed one item at a time, can say about the chance of a ceasefire.
- How that estimate moves as the news changes, and whether it turns out to be right.
- Which language models reason well about politics when all of them get the same news and the same questions.

It is a personal study, open so that anyone can check it: the news labels, the estimates, the prompts and the code are all here.

## How it works

1. **Collect.** More than 21,000 news items from 31 sources: Ukrainian authorities, international bodies, major agencies, Russian authorities. Every source has its own monthly quota, the same in every year, so that the years can be compared.
2. **Weigh.** AI puts an item on the war pan or the peace pan, gives it a weight from 1 to 5 and explains why. Statements by the Russian authorities weigh half as much.
3. **Estimate.** Separately, AI answers one question: will a full ceasefire lasting at least 30 days begin within a year? Every estimate is dated and stays in the archive.

## A second conflict: the US and Cuba

[Separate scales](https://vitalii0088.github.io/terezy-myru/en/cuba/) hold the news about the conflict between the US and Cuba since the fuel blockade began on 29 January 2026. Here AI estimates the chance of a deal that stops the strikes and the blockade. Statements by both governments weigh half as much as other news. [Data](conflicts/cuba/reports/data.md) · [Forecasts](conflicts/cuba/forecasts), in Ukrainian

## Year by year

| Year | News on the war pan | News on the peace pan | Chance of a ceasefire within a year, out of 100 |
|:--|--:|--:|--:|
| 2022 | 702 | 72 | 5 |
| 2023 | 620 | 44 | 4 |
| 2024 | 704 | 44 | 19 |
| 2025 | 741 | 138 | 17 |

The rest of the news is neutral. The estimates for these years were made at the end of 2026: AI was asked not to rely on later events, but that cannot be guaranteed. The latest estimate is in [forecasts](forecasts).

## Does your model understand politics?

Every model gets the same news and the same questions, and is judged by what really happened. 121 questions about the past show how a model reasons. The fair test is 22 questions about the future, registered on 23 December 2026, before their answers existed.

```
npm run bench -- --model opus
VAGA_AGENT="ollama run llama3.1" npm run bench -- --name llama3.1
npm run score
```

Any command works if it reads a prompt from standard input and prints JSON. Without installing anything, open "Compare models" on [the site](https://vitalii0088.github.io/terezy-myru/en/), copy the prompt into any chat and paste the answer back.

## Run it yourself

You need [Node.js](https://nodejs.org) 20 or newer.

```
npm install
npm run build
npm start
```

The site opens at http://localhost:4173, English is at http://localhost:4173/en/. `npm run update` collects and weighs fresh news; it calls `claude` (Claude Code) under your own subscription. All commands: [docs/development.md](docs/development.md) (in Ukrainian).

## Limits

- This is a sample, not all the news of the war. Nobody verified the reports themselves.
- From Reuters, AP, BBC and international bodies the models mostly saw only headlines.
- Labels were made by a model and not checked by people. Found a mistake? [Correct the label](CONTRIBUTING.md) (in Ukrainian) or [open an issue](https://github.com/vitalii0088/terezy-myru/issues).
- A difference of a few points between estimates may be chance.
- News is not translated: English reports are shown word for word, the others in Ukrainian. Only the analysis is translated, by a model.

## Licences

Code: [MIT](LICENSE). Labels, questions and model answers: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). News texts belong to their publishers; photographs and fonts keep their own licences: [LICENSE-DATA.md](LICENSE-DATA.md) (in Ukrainian). To cite this work, use [CITATION.cff](CITATION.cff).
