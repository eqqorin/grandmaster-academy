# Four-unit pressure correction

All work is an isolated trial based on ae92aa24d73374dced33481aa0fcbbeacb2c0ca3.
Keep the default executable and website unchanged. Use no player data.

* Reuse the exact self-play split and features of [kingnet](https://github.com/eqqorin/grandmaster-academy/tree/ce4ad518b31d655e5179b7bc55e16f93160ecd29/engine-core/experiments/kingnet).
  Fit four clipped units shared across both colors. Quantize the forward
  pass during training. Keep the ±80 cp correction out of queenless play.
* Compare two feature sets with and without the two safe-check counts.
  Compare two weights on examples with a reference score within 150 cp,
  one and two. Use one deterministic initialization per feature set.
  Choose the lowest validation mean absolute error plus half the
  validation error within 150 cp. Retain all four records. Use an
  independently fitted tempo during training only. Report the selected
  model on the pre-existing test split. Earlier kingnet development saw
  its aggregate results. This is a development comparison.
* Check every integer correction against a separate NumPy computation,
  both orientations of sampled boards, Rust tests, Clippy, native/WASM
  parity, shallow tactics and previously observed losses. Test only the
  selected model against the control in games. Do not substitute a runner-up.
* Use the fresh 64-line development book from seed 36142709. Exclude
  diagrams shared by the training set and opening boundaries. Freeze
  binary and book identities before starting the paired match. The
  experiment cannot authorize release or a general strength claim.
