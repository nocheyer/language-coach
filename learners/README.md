# Learners

Each person who uses the app gets a folder here, named with their id:

```
learners/<id>/
  learner.json        settings (copy one from examples/)
  profile.md          who they are, so the scenes and the partner fit their life
  partner-prompt.md   their conversation partner's instructions (from languages/<code>/partner-prompt.md)
  progress.md         session notes and level checks (written by the tools and the coach)
  errors.md           every fix, for finding patterns
  episodes/           each day's brief, script and audio
  deck/               a local backup of the phrase deck, plus cached drill audio
  memos/              reviews of audio files run on the computer
```

Everything in here except this README is ignored by git, because it is personal: your profile, your mistakes, your
voice. Back it up somewhere private if you want to keep it. The app's database holds the deck, the episodes and every
session, so the app keeps working even if this folder is lost.
