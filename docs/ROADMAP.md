# Roadmap

What is left to do, most urgent first. Done items move to `CHANGELOG.md`.

## 1. TV checks never finished in earlier test runs

From the pre-release03 to pre-release06 runs, cut short or skipped:

- [ ] T5, T6, T9, T11, T12, T13, T14 of the TV test plan.
- [ ] T8 (background and return) through Hearth's own feed and after 10 minutes away.
- [ ] Network cut for 30 s at a changed speed (10 s passed).
- [ ] 50 fps video: back at 1x after a speed ladder it stayed at 720p for over a minute; check whether that is YouTube's choice.
- [ ] Physical HOME button (Hearth's home hook stops webOS Home; tested only by launching Hearth).
- [ ] First Green press after a long idle sometimes does not reach the app; one Green after Back on Home did not open the panel (not reproduced).
- [ ] Questions for the user from the reports (marked 👤): icon in Hearth's feed, start screen look.

Known, not ours: a deep link on a TV with no account lands on YouTube's "Add account" screen; webOS unloads web apps while its browser is open (the video position is lost).

## 2. Releases and repository

- [ ] The tag `v1.0.0-pre-release07` did not create a GitHub release: check that Actions are on for this repository and that `release.yml` ran.
- [x] Turn on GitHub private vulnerability reporting (SECURITY.md points to it).
- [ ] Decide whether to rewrite old commit messages that name the test TV's model.
- [x] Update the build tooling for `npm audit` (`@webos-tools/cli` `^3.2.6` + `npm audit fix`: 58 → 25 build-only advisories, all remaining transitive inside `@webos-tools/cli`).
- [x] Lint debt resolved (`npm run lint`, `npm run type-check`, and `npm run i18n:check` pass with 0 errors).

## 3. Later

- [ ] Profile SponsorBlock's work during playback on a TV (in jsdom it is half of the session's script time, mostly the bar lookup while the bar is missing).
- [ ] Keep `docs/perf.md` going: one change at a time, before and after numbers, kept or not.
