<div align="center">

# PokePlay

### Game Boy Advance games, right in your browser.

Open the page, pick a game, play. On your computer, tablet or phone.<br>
Nothing to install and no account needed.

[![Play now](https://img.shields.io/badge/▶_PLAY_NOW-ff6a4d?style=for-the-badge)](https://game-boy-advance-emu-on-browser.vercel.app)

![Vanilla JavaScript](https://img.shields.io/badge/Vanilla-JavaScript-9bdcff?style=flat-square&labelColor=0b151c)
![No dependencies](https://img.shields.io/badge/Dependencies-none-9bdcff?style=flat-square&labelColor=0b151c)
![No build step](https://img.shields.io/badge/Build_step-none-9bdcff?style=flat-square&labelColor=0b151c)
![Works on](https://img.shields.io/badge/Works_on-computer_·_tablet_·_phone-9bdcff?style=flat-square&labelColor=0b151c)

<img src="docs/hero.jpg" alt="PokePlay running on a computer and on a phone" width="100%">

</div>

## What you can do with it

| | |
| :-- | :-- |
| 🎮 **Play right away** | Choose from the games on the front page, or open your own `.gba` file. |
| 💾 **Save at any moment** | 10 save states for every game, on top of the game's own saves. |
| 📱 **Play on any screen** | Touch controls on phones and tablets, keyboard on computers. |
| ⏩ **Skip the slow parts** | 2×, 4× and 8× speed, and the music keeps its normal pitch. |
| 🛠️ **Make it yours** | Copy the project, add your own games and host your own arcade. |

## Start playing

1. Open **[PokePlay](https://game-boy-advance-emu-on-browser.vercel.app)**.
2. Pick a game, or choose **Open a .gba file**.
3. The first time, a short guide shows the controls for the device you are on.

<img src="docs/library.jpg" alt="The games page" width="100%">

### Made for your thumbs

Hold your phone upright, or turn it sideways for a bigger picture. If a button is out of reach, move or resize it with **Menu → Edit layout**.

<img src="docs/phone-side.jpg" alt="Touch controls on a phone held sideways" width="100%">

### Made for your keyboard

<img src="docs/guide.jpg" alt="The guide showing all keyboard controls" width="100%">

| Game | Key | | Player | Key |
| :-- | :-- | :-: | :-- | :-- |
| Move | Arrow keys | | Quick save | `F5` |
| A / B | `Z` / `X` | | Quick load | `F8` |
| L / R | `A` / `S` | | Load slot 1–7 | `1` – `7` |
| Start | `Enter` | | Save to slot 1–7 | `Shift` + `1` – `7` |
| Select | `Backspace` | | Fullscreen / Pause | `F` / `P` |
| | | | Restart | `R` twice |

The game buttons and most player keys can be changed under **How to play → Change keys**.

## Never lose your progress

- **3 quick saves.** One press saves the exact moment. The last three are kept, and a new one replaces the oldest.
- **7 save slots.** These stay until you replace or delete them.
- **Keep.** Copies a quick save to an empty slot.
- **Undo.** Loaded the wrong save? Go straight back to where you were.

Saves stay in your own browser and are never uploaded. That also means they don't follow you to another device, and clearing the site's data deletes them.

## Host your own

It is a plain website, so there is nothing to build.

```bash
git clone https://github.com/GauravGit-007/Game-Boy-Advance-Emu-on-Browser.git
cd Game-Boy-Advance-Emu-on-Browser
npx serve .
```

Then open the address it prints. To put your own copy online, fork the repo and import it into any static host, such as Vercel. Use an `https` address, because browsers only give sound its own thread there.

**Add a game to the front page:** put the game and a poster in the project, then add an entry to [`pokeplay/games.js`](pokeplay/games.js):

```js
{
  id: 'my_game', title: 'My Game', genre: 'Puzzle',
  file: 'gba games list/my-game.gba',
  poster: 'posters/my-game.png',
  desc: 'One line about the game.'
}
```

## How it works

The whole console is recreated in JavaScript and runs on your device.

```mermaid
flowchart LR
    ROM[Game file] --> CPU[Processor<br>ARM7TDMI]
    KEYS[Keyboard or touch] --> CPU
    CPU <--> MEM[Memory, timers<br>and cartridge]
    CPU --> VIDEO[Graphics] --> CANVAS[Canvas]
    CPU --> SOUND[Sound] --> AUDIO[Audio thread]
    MEM <--> SAVES[(Saves in<br>your browser)]
```

| Where | What |
| :-- | :-- |
| [`pokeplay/gba/`](pokeplay/gba) | The emulator: processor, memory, graphics and sound |
| [`pokeplay/gba/audio-stream.js`](pokeplay/gba/audio-stream.js) | Keeps the sound smooth, also at other speeds |
| [`pokeplay/savestates.js`](pokeplay/savestates.js) | Stores save states |
| [`pokeplay/app.js`](pokeplay/app.js) | The interface: controls, menus and save slots |
| [`pokeplay/games.js`](pokeplay/games.js) | The list of games |

## Good to know

- *Super Mario Bros. (Classic NES)* crashes when it starts.
- Trading and battling over a link cable are not supported.
- 8× is a maximum. How fast a game really runs depends on the game and your device.

Found something else? [Open an issue](https://github.com/GauravGit-007/Game-Boy-Advance-Emu-on-Browser/issues) and mention the game, your device and your browser.

## Credits and legal

The emulator core is based on [GBA.js](https://github.com/endrift/gbajs) by Jeffrey Pfau (endrift), under the [BSD 2-Clause licence](pokeplay/gba/COPYING).

Games belong to their respective owners. This project is made for learning and is not affiliated with Nintendo.

<div align="center">

Made by **Gaurav**

</div>
