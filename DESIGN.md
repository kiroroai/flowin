# Flowin design direction

Reading this as: a mobile production workspace for one YouTube creator working
from a phone, in a warm dark studio-console language.
Dial: ENERGY 2 / RHYTHM 2 / MOTION 1.

## Identity

- Motif: the production slate. Accounts are numbered like takes on a slate
  (01, 02, 03 in the display face). It is specific to this product: the user
  runs 19 Flow accounts and 10 ElevenLabs accounts as production capacity.
- Brand mark: three vertical bars of uneven height. It reads as both film
  frames and an audio waveform, the two things Flowin produces (video, voice).

## Palette (2 cores + 1 accent, neutrals free)

- Core 1: warm charcoal ink `#12100d` to `#1c1915` (surfaces). Warm, not the
  blue-black every AI tool ships. Reason: studio at night, and it separates
  Flowin from the violet desktop app it is modelled on.
- Core 2: bone `#ece7dd` (text and the ElevenLabs voice mark). Reason: paper
  slate cards, warm against the charcoal.
- Accent: marigold `#e9a13b`, used only at the key moment: the Open button on
  each card and the active navigation marker. Reason: a studio tally lamp.
  Everywhere else stays matte. No gradients anywhere: colour is flat, hierarchy
  comes from size and weight, not glow.

## Typography

- Display: Archivo (600/700, tight tracking) for the wordmark, take numbers
  and page titles. Reason: expanded grotesque, poster-like, reads as a
  production credit block, and it is not the default Inter/Geist pairing.
- Body: system sans on the device. Reason: the phone is the product; body text
  must render instantly and read at 15px with no webfont wait.

## Components (assets built in this repo, no library)

- Buttons: one primary style (marigold, ink text, 10px radius, 48px tall),
  one secondary (surface, bone text, hairline border). No arrows on buttons:
  the label names the action.
- Cards: account card = take number, name, service, honest session status,
  one primary Open button, two quiet text actions (Rename, Remove). Favourite
  is a real toggle in the card corner. No decorative status dots: status text
  says the real state ("Sesi belum terhubung" until the session server exists).
- Service switcher: a segmented control (two segments, Flow and ElevenLabs),
  not a row of pills.
- Navigation: sidebar on wide screens, bottom bar on phones, active item
  marked with marigold text plus weight, not a filled pill.

## Radius and spacing

- Radius scale: 10px controls, 14px cards, 18px panels. Nothing is pill shaped
  except the toast, which is a transient message, not a control.
- Spacing scale: 4, 8, 12, 16, 24, 32. Mobile uses the smaller register,
  tap targets stay at least 44px.

## Motion

- MOTION 1: hover and active states only, plus a 120ms opacity fade when a
  view changes. Nothing loops. `prefers-reduced-motion` removes the fade.
